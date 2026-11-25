// Indicator calculation + early-warning flag generation.
// No "server-only" import so the seed script can reuse it.
import { prisma, type FlagStatus } from "@stc/db";
import {
  attendancePercentage,
  average,
  evaluateRules,
  markPercentage,
  round2,
  type AttendanceMark,
  type Rule,
} from "@stc/core";

export type StudentIndicators = {
  attendancePct: number | null;
  sessions: number;
  present: number;
  late: number;
  absent: number;
  averageMarkPct: number | null;
  assignmentsDue: number;
  submitted: number;
  missingAssignments: number;
  completionPct: number | null;
  trend: { label: string; date: Date; pct: number; subject: string }[];
};

/**
 * Indicators for many students in a few queries. Optional subjectId narrows
 * everything to one subject (teacher's class view).
 */
export async function computeIndicators(studentIds: string[], subjectId?: string) {
  const result = new Map<string, StudentIndicators>();
  if (studentIds.length === 0) return result;
  const students = await prisma.studentProfile.findMany({
    where: { id: { in: studentIds } },
    select: { id: true, classId: true, user: { select: { institution: { select: { lateCountsAsPresent: true } } } } },
  });
  const lateCounts = students[0]?.user.institution.lateCountsAsPresent ?? true;
  const subjectFilter = subjectId ? { subjectId } : {};

  const [records, marks, assignments, submissions] = await Promise.all([
    prisma.attendanceRecord.findMany({
      where: { studentId: { in: studentIds }, session: subjectFilter },
      select: { studentId: true, status: true },
    }),
    prisma.mark.findMany({
      where: { studentId: { in: studentIds }, isAbsent: false, obtained: { not: null }, assessment: { status: "PUBLISHED", ...subjectFilter } },
      select: {
        studentId: true,
        obtained: true,
        assessment: { select: { title: true, date: true, maxMarks: true, subject: { select: { code: true } } } },
      },
      orderBy: { assessment: { date: "asc" } },
    }),
    prisma.assignment.findMany({
      where: { classId: { in: [...new Set(students.map((s) => s.classId).filter((c): c is string => !!c))] }, dueAt: { lt: new Date() }, ...subjectFilter },
      select: { id: true, classId: true },
    }),
    prisma.submission.findMany({
      where: { studentId: { in: studentIds }, assignment: subjectFilter },
      select: { studentId: true, assignmentId: true },
    }),
  ]);

  for (const s of students) {
    const statuses = records.filter((r) => r.studentId === s.id).map((r) => r.status as AttendanceMark);
    const own = marks.filter((m) => m.studentId === s.id);
    const trend = own.map((m) => ({
      label: m.assessment.title,
      date: m.assessment.date,
      subject: m.assessment.subject.code,
      pct: markPercentage(Number(m.obtained), Number(m.assessment.maxMarks)),
    }));
    const due = assignments.filter((a) => a.classId === s.classId);
    const submittedIds = new Set(submissions.filter((x) => x.studentId === s.id).map((x) => x.assignmentId));
    const submittedDue = due.filter((a) => submittedIds.has(a.id)).length;
    result.set(s.id, {
      attendancePct: attendancePercentage(statuses, lateCounts),
      sessions: statuses.length,
      present: statuses.filter((x) => x === "PRESENT").length,
      late: statuses.filter((x) => x === "LATE").length,
      absent: statuses.filter((x) => x === "ABSENT").length,
      averageMarkPct: average(trend.map((t) => t.pct)),
      assignmentsDue: due.length,
      submitted: submittedDue,
      missingAssignments: due.length - submittedDue,
      completionPct: due.length ? round2((submittedDue / due.length) * 100) : null,
      trend,
    });
  }
  return result;
}

/** One point per assessment date (average across subjects that day), chronological. */
export function trendByDate(trend: StudentIndicators["trend"]) {
  const byDay = new Map<string, number[]>();
  for (const t of trend) {
    const k = t.date.toISOString().slice(0, 10);
    byDay.set(k, [...(byDay.get(k) ?? []), t.pct]);
  }
  return [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => average(v)!);
}

const OPEN_STATUSES: FlagStatus[] = ["OPEN", "IN_REVIEW"];

/**
 * Evaluate enabled warning rules for the given students (default: all active students).
 * Creates a flag when a rule fires and no open flag exists; refreshes the value/explanation
 * of an existing open flag. Never closes flags — that is the teacher's decision.
 */
export async function evaluateProgress(institutionId: string, studentIds?: string[]) {
  const institution = await prisma.institution.findUniqueOrThrow({
    where: { id: institutionId },
    include: { warningRules: true },
  });
  const rules: Rule[] = institution.warningRules.map((r) => ({
    id: r.id,
    kind: r.kind,
    isEnabled: r.isEnabled,
    // Attendance threshold follows the institution setting.
    threshold: r.kind === "LOW_ATTENDANCE" ? institution.lowAttendanceThreshold : Number(r.threshold),
  }));
  const ids =
    studentIds ??
    (
      await prisma.studentProfile.findMany({
        where: { user: { institutionId, isActive: true } },
        select: { id: true },
      })
    ).map((s) => s.id);
  const indicators = await computeIndicators(ids);
  const existing = await prisma.progressFlag.findMany({
    where: { studentId: { in: ids }, status: { in: OPEN_STATUSES }, subjectId: null },
    select: { id: true, studentId: true, ruleId: true },
  });

  let created = 0;
  for (const [studentId, ind] of indicators) {
    const triggers = evaluateRules(
      { ...ind, assessmentTrend: trendByDate(ind.trend) },
      rules,
    );
    for (const t of triggers) {
      const open = existing.find((f) => f.studentId === studentId && f.ruleId === t.ruleId);
      if (open) {
        await prisma.progressFlag.update({
          where: { id: open.id },
          data: { observedValue: t.observedValue, explanation: t.explanation },
        });
      } else {
        await prisma.progressFlag.create({
          data: { studentId, ruleId: t.ruleId, observedValue: t.observedValue, explanation: t.explanation },
        });
        created++;
      }
    }
  }
  return { evaluated: ids.length, created };
}

export async function evaluateClass(classId: string) {
  const cls = await prisma.class.findUniqueOrThrow({ where: { id: classId }, select: { institutionId: true } });
  const students = await prisma.studentProfile.findMany({ where: { classId }, select: { id: true } });
  return evaluateProgress(cls.institutionId, students.map((s) => s.id));
}

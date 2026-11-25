import "server-only";
import { prisma, type Prisma } from "@stc/db";
import { attendancePercentage, average, markPercentage, type AttendanceMark } from "@stc/core";
import { format, startOfWeek, subWeeks } from "date-fns";

export async function lateCounts(institutionId: string) {
  const i = await prisma.institution.findUniqueOrThrow({ where: { id: institutionId } });
  return i;
}

/** Weekly attendance % for the last n weeks. */
export async function attendanceTrend(where: Prisma.AttendanceSessionWhereInput, lateAsPresent: boolean, weeks = 8) {
  const from = startOfWeek(subWeeks(new Date(), weeks - 1), { weekStartsOn: 1 });
  const records = await prisma.attendanceRecord.findMany({
    where: { session: { ...where, date: { gte: from } } },
    select: { status: true, session: { select: { date: true } } },
  });
  const buckets = new Map<string, AttendanceMark[]>();
  for (let i = weeks - 1; i >= 0; i--)
    buckets.set(format(startOfWeek(subWeeks(new Date(), i), { weekStartsOn: 1 }), "d MMM"), []);
  for (const r of records) {
    const d = r.session.date;
    const local = new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    buckets.get(format(startOfWeek(local, { weekStartsOn: 1 }), "d MMM"))?.push(r.status);
  }
  return [...buckets.entries()]
    .filter(([, v]) => v.length)
    .map(([label, v]) => ({ label, value: attendancePercentage(v, lateAsPresent)! }));
}

export async function institutionOverview(institutionId: string) {
  const inst = await prisma.institution.findUniqueOrThrow({ where: { id: institutionId } });
  const scope = { user: { institutionId, isActive: true } };
  const [students, teachers, classes, subjects, records, marks, pendingReview, flagged, classRows, subjectRows] =
    await Promise.all([
      prisma.studentProfile.count({ where: scope }),
      prisma.teacherProfile.count({ where: scope }),
      prisma.class.count({ where: { institutionId } }),
      prisma.subject.count({ where: { institutionId } }),
      prisma.attendanceRecord.findMany({ where: { session: { class: { institutionId } } }, select: { status: true } }),
      prisma.mark.findMany({
        where: { obtained: { not: null }, assessment: { status: "PUBLISHED", class: { institutionId } } },
        select: { obtained: true, assessment: { select: { maxMarks: true, subject: { select: { code: true } } } } },
      }),
      prisma.submission.count({ where: { status: { in: ["SUBMITTED", "LATE"] }, assignment: { class: { institutionId } } } }),
      prisma.progressFlag.findMany({
        where: { status: { in: ["OPEN", "IN_REVIEW"] }, student: scope },
        distinct: ["studentId"],
        select: { studentId: true },
      }),
      prisma.class.findMany({
        where: { institutionId },
        select: { name: true, section: true, _count: { select: { students: { where: { user: { isActive: true } } } } } },
        orderBy: [{ name: "asc" }, { section: "asc" }],
      }),
      prisma.subject.findMany({ where: { institutionId }, select: { code: true }, orderBy: { code: "asc" } }),
    ]);

  const pcts = marks.map((m) => ({ code: m.assessment.subject.code, pct: markPercentage(Number(m.obtained), Number(m.assessment.maxMarks)) }));
  const performanceBySubject = subjectRows
    .map((s) => ({ label: s.code, value: average(pcts.filter((p) => p.code === s.code).map((p) => p.pct)) }))
    .filter((d): d is { label: string; value: number } => d.value !== null);

  const now = new Date();
  const dueAssignments = await prisma.assignment.findMany({
    where: { class: { institutionId }, dueAt: { lt: now } },
    select: { _count: { select: { submissions: true } }, class: { select: { _count: { select: { students: true } } } } },
  });
  const subCounts = await prisma.submission.groupBy({
    by: ["status"],
    where: { assignment: { class: { institutionId } } },
    _count: true,
  });
  const missing = dueAssignments.reduce((n, a) => n + Math.max(0, a.class._count.students - a._count.submissions), 0);
  const sc = (s: string) => subCounts.find((x) => x.status === s)?._count ?? 0;

  return {
    institution: inst,
    kpis: {
      students, teachers, classes, subjects,
      attendancePct: attendancePercentage(records.map((r) => r.status), inst.lateCountsAsPresent),
      averagePct: average(pcts.map((p) => p.pct)),
      pendingReview,
      flaggedStudents: flagged.length,
    },
    charts: {
      attendanceTrend: await attendanceTrend({ class: { institutionId } }, inst.lateCountsAsPresent),
      classDistribution: classRows.map((c) => ({ label: `${c.name.split(" ").map((w) => w[0]).join("")}-${c.section}`, value: c._count.students })),
      performanceBySubject,
      submissions: [
        { label: "On time", value: sc("SUBMITTED") },
        { label: "Late", value: sc("LATE") },
        { label: "Reviewed", value: sc("REVIEWED") },
        { label: "Missing", value: missing },
      ],
    },
  };
}

export async function recentActivity(institutionId: string, take = 8) {
  return prisma.auditLog.findMany({
    where: { actor: { institutionId } },
    orderBy: { createdAt: "desc" },
    take,
    include: { actor: { select: { name: true, role: true } } },
  });
}

/** Class average, highest and lowest % for each assessment. */
export function assessmentStats(a: { maxMarks: Prisma.Decimal; marks: { obtained: Prisma.Decimal | null; isAbsent: boolean }[] }) {
  const pcts = a.marks
    .filter((m) => !m.isAbsent && m.obtained !== null)
    .map((m) => markPercentage(Number(m.obtained), Number(a.maxMarks)));
  return {
    count: pcts.length,
    average: average(pcts),
    highest: pcts.length ? Math.max(...pcts) : null,
    lowest: pcts.length ? Math.min(...pcts) : null,
  };
}

import "server-only";
import { prisma, type Prisma } from "@stc/db";
import { attendancePercentage, average, markPercentage, round2, ruleLabels } from "@stc/core";
import { fmtDateTime, fmtDay, parseIsoDay, titleCase } from "@/lib/format";
import { assessmentStats } from "./stats.service";

export const reportTypes = {
  attendance: "Student attendance",
  "subject-attendance": "Subject-wise attendance",
  performance: "Student performance",
  "class-performance": "Class performance summary",
  assignments: "Assignment completion",
  attention: "Students requiring attention",
} as const;
export type ReportType = keyof typeof reportTypes;

export type ReportFilters = { classId?: string; subjectId?: string; studentId?: string; from?: string; to?: string };
export type Report = { title: string; columns: string[]; numeric: boolean[]; rows: (string | number)[][] };

const dateRange = (f: ReportFilters): Prisma.DateTimeFilter | undefined =>
  f.from || f.to ? { ...(f.from && { gte: parseIsoDay(f.from) }), ...(f.to && { lte: parseIsoDay(f.to) }) } : undefined;

const className = (c: { name: string; section: string }) => `${c.name} ${c.section}`;

export async function buildReport(institutionId: string, type: ReportType, f: ReportFilters): Promise<Report> {
  const inst = await prisma.institution.findUniqueOrThrow({ where: { id: institutionId } });
  const studentWhere: Prisma.StudentProfileWhereInput = {
    user: { institutionId },
    ...(f.classId && { classId: f.classId }),
    ...(f.studentId && { id: f.studentId }),
  };
  const classWhere: Prisma.ClassWhereInput = { institutionId, ...(f.classId && { id: f.classId }) };
  const subj = f.subjectId ? { subjectId: f.subjectId } : {};
  const date = dateRange(f);

  switch (type) {
    case "attendance": {
      const students = await prisma.studentProfile.findMany({
        where: studentWhere,
        include: {
          user: { select: { name: true } }, class: true,
          attendanceRecords: { where: { session: { ...subj, ...(date && { date }) } }, select: { status: true } },
        },
        orderBy: [{ class: { name: "asc" } }, { rollNumber: "asc" }],
      });
      return {
        title: reportTypes[type],
        columns: ["Student", "Student ID", "Class", "Sessions", "Present", "Late", "Absent", "Attendance %"],
        numeric: [false, false, false, true, true, true, true, true],
        rows: students.map((s) => {
          const st = s.attendanceRecords.map((r) => r.status);
          return [
            s.user.name, s.studentCode, s.class ? className(s.class) : "—", st.length,
            st.filter((x) => x === "PRESENT").length, st.filter((x) => x === "LATE").length, st.filter((x) => x === "ABSENT").length,
            attendancePercentage(st, inst.lateCountsAsPresent) ?? "—",
          ];
        }),
      };
    }
    case "subject-attendance": {
      const tas = await prisma.teachingAssignment.findMany({
        where: { class: classWhere, ...subj },
        include: {
          class: true, subject: true, teacher: { include: { user: { select: { name: true } } } },
        },
        orderBy: [{ class: { name: "asc" } }, { subject: { code: "asc" } }],
      });
      const rows = [];
      for (const ta of tas) {
        const sessions = await prisma.attendanceSession.findMany({
          where: { classId: ta.classId, subjectId: ta.subjectId, ...(date && { date }) },
          select: { records: { where: f.studentId ? { studentId: f.studentId } : {}, select: { status: true } } },
        });
        const st = sessions.flatMap((s) => s.records.map((r) => r.status));
        rows.push([className(ta.class), `${ta.subject.code} ${ta.subject.name}`, ta.teacher.user.name, sessions.length, attendancePercentage(st, inst.lateCountsAsPresent) ?? "—"]);
      }
      return {
        title: reportTypes[type],
        columns: ["Class", "Subject", "Teacher", "Sessions held", "Attendance %"],
        numeric: [false, false, false, true, true],
        rows,
      };
    }
    case "performance": {
      const students = await prisma.studentProfile.findMany({
        where: studentWhere,
        include: {
          user: { select: { name: true } }, class: true,
          marks: {
            where: { isAbsent: false, obtained: { not: null }, assessment: { status: "PUBLISHED", ...subj, ...(date && { date }) } },
            select: { obtained: true, assessment: { select: { maxMarks: true } } },
          },
        },
        orderBy: [{ class: { name: "asc" } }, { rollNumber: "asc" }],
      });
      return {
        title: reportTypes[type],
        columns: ["Student", "Student ID", "Class", "Assessments", "Average %", "Highest %", "Lowest %"],
        numeric: [false, false, false, true, true, true, true],
        rows: students.map((s) => {
          const p = s.marks.map((m) => markPercentage(Number(m.obtained), Number(m.assessment.maxMarks)));
          return [s.user.name, s.studentCode, s.class ? className(s.class) : "—", p.length, average(p) ?? "—",
            p.length ? Math.max(...p) : "—", p.length ? Math.min(...p) : "—"];
        }),
      };
    }
    case "class-performance": {
      const assessments = await prisma.assessment.findMany({
        where: { class: classWhere, status: "PUBLISHED", ...subj, ...(date && { date }) },
        include: { class: true, subject: true, marks: { where: f.studentId ? { studentId: f.studentId } : {} } },
        orderBy: [{ class: { name: "asc" } }, { date: "asc" }],
      });
      return {
        title: reportTypes[type],
        columns: ["Class", "Subject", "Assessment", "Date", "Max", "Class average %", "Highest %", "Lowest %"],
        numeric: [false, false, false, false, true, true, true, true],
        rows: assessments.map((a) => {
          const s = assessmentStats(a);
          return [className(a.class), a.subject.code, a.title, fmtDay(a.date), Number(a.maxMarks), s.average ?? "—", s.highest ?? "—", s.lowest ?? "—"];
        }),
      };
    }
    case "assignments": {
      const assignments = await prisma.assignment.findMany({
        where: { class: classWhere, ...subj, ...(date && { dueAt: date }) },
        include: {
          class: { include: { _count: { select: { students: true } } } }, subject: true,
          submissions: { where: f.studentId ? { studentId: f.studentId } : {}, select: { status: true, isLate: true } },
        },
        orderBy: { dueAt: "asc" },
      });
      return {
        title: reportTypes[type],
        columns: ["Assignment", "Class", "Subject", "Due", "Submitted", "Late", "Reviewed", "Missing", "Completion %"],
        numeric: [false, false, false, false, true, true, true, true, true],
        rows: assignments.map((a) => {
          const total = f.studentId ? 1 : a.class._count.students;
          const n = a.submissions.length;
          return [a.title, className(a.class), a.subject.code, fmtDateTime(a.dueAt), n,
            a.submissions.filter((s) => s.isLate).length, a.submissions.filter((s) => s.status === "REVIEWED").length,
            a.dueAt < new Date() ? total - n : "—", total ? round2((n / total) * 100) : "—"];
        }),
      };
    }
    case "attention": {
      const flags = await prisma.progressFlag.findMany({
        where: { status: { in: ["OPEN", "IN_REVIEW"] }, student: studentWhere, ...(date && { createdAt: date }) },
        include: { student: { include: { user: { select: { name: true } }, class: true } }, rule: true, interventions: true },
        orderBy: { createdAt: "desc" },
      });
      return {
        title: reportTypes[type],
        columns: ["Student", "Class", "Warning", "Explanation", "Status", "Raised", "Interventions"],
        numeric: [false, false, false, false, false, false, true],
        rows: flags.map((fl) => [fl.student.user.name, fl.student.class ? className(fl.student.class) : "—",
          ruleLabels[fl.rule.kind], fl.explanation, titleCase(fl.status), fmtDay(fl.createdAt), fl.interventions.length]),
      };
    }
  }
}

export function toCsv(r: Report) {
  const esc = (v: string | number) => {
    let s = String(v);
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; // neutralise spreadsheet formula injection
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [r.columns, ...r.rows].map((row) => row.map(esc).join(",")).join("\r\n");
}

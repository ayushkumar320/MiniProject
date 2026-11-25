import { notFound, redirect } from "next/navigation";
import { prisma } from "@stc/db";
import { isoDate } from "@stc/core";
import { AttendanceSheet } from "@/components/teacher/attendance-sheet";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { requireTeacher } from "@/lib/auth/session";
import { fmtDay, parseIsoDay, todayIso } from "@/lib/format";

export default async function TakeAttendance({ searchParams }: PageProps<"/teacher/attendance/take">) {
  const me = await requireTeacher();
  const sp = await searchParams;
  const date = isoDate.safeParse(sp.date).success ? (sp.date as string) : todayIso();
  if (date > todayIso()) redirect(`/teacher/attendance/take?ta=${sp.ta}`);
  const ta = typeof sp.ta === "string"
    ? await prisma.teachingAssignment.findUnique({ where: { id: sp.ta }, include: { class: true, subject: true } })
    : null;
  if (!ta || ta.teacherId !== me.teacherId) notFound();

  // One session per class+subject+date: open the existing one for editing instead of duplicating.
  const existing = await prisma.attendanceSession.findUnique({
    where: { classId_subjectId_date: { classId: ta.classId, subjectId: ta.subjectId, date: parseIsoDay(date) } },
  });
  if (existing) redirect(`/teacher/attendance/${existing.id}`);

  const students = await prisma.studentProfile.findMany({
    where: { classId: ta.classId, user: { isActive: true } }, include: { user: true }, orderBy: { rollNumber: "asc" },
  });
  return (
    <>
      <PageHeader
        title={`${ta.class.name} · ${ta.class.section}`}
        description={`${ta.subject.code} ${ta.subject.name} · ${fmtDay(parseIsoDay(date), "EEEE, d MMMM yyyy")}`}
        back={{ href: "/teacher/attendance", label: "Attendance" }}
      />
      {students.length === 0 ? (
        <EmptyState title="No students enrolled" description="Ask your administrator to enrol students in this class." />
      ) : (
        <AttendanceSheet teachingAssignmentId={ta.id} date={date} students={students.map((s) => ({ id: s.id, name: s.user.name, roll: s.rollNumber }))} />
      )}
    </>
  );
}

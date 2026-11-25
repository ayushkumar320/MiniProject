import { notFound } from "next/navigation";
import { prisma } from "@stc/db";
import { AttendanceSheet } from "@/components/teacher/attendance-sheet";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { StatusBadge } from "@/components/shared/status-badge";
import { requireTeacher } from "@/lib/auth/session";
import { fmtDateTime, fmtDay, toIsoDay } from "@/lib/format";

export default async function SessionPage({ params }: PageProps<"/teacher/attendance/[sessionId]">) {
  const me = await requireTeacher();
  const { sessionId } = await params;
  const session = await prisma.attendanceSession.findUnique({
    where: { id: sessionId },
    include: {
      class: true, subject: true,
      records: { include: { auditLogs: { include: { changedBy: { select: { name: true } } }, orderBy: { changedAt: "desc" } }, student: { include: { user: true } } } },
    },
  });
  if (!session) notFound();
  const ta = await prisma.teachingAssignment.findUnique({ where: { classId_subjectId: { classId: session.classId, subjectId: session.subjectId } } });
  if (!ta || ta.teacherId !== me.teacherId) notFound();

  const roster = await prisma.studentProfile.findMany({
    where: { classId: session.classId, user: { isActive: true } }, include: { user: true }, orderBy: { rollNumber: "asc" },
  });
  const existing = Object.fromEntries(session.records.map((r) => [r.studentId, r.status]));
  const audit = session.records.flatMap((r) => r.auditLogs.map((l) => ({ ...l, student: r.student.user.name }))).sort((a, b) => +b.changedAt - +a.changedAt);

  return (
    <>
      <PageHeader
        title={`${session.class.name} · ${session.class.section}`}
        description={`${session.subject.code} · ${fmtDay(session.date, "EEEE, d MMMM yyyy")} · last saved ${fmtDateTime(session.updatedAt)}`}
        back={{ href: "/teacher/attendance", label: "Attendance" }}
      />
      <div className="space-y-4">
        <AttendanceSheet
          teachingAssignmentId={ta.id}
          date={toIsoDay(session.date)}
          students={roster.map((s) => ({ id: s.id, name: s.user.name, roll: s.rollNumber }))}
          existing={existing}
        />
        <Section title="Change history" description="Every edit to a recorded status is kept.">
          {audit.length === 0 ? <p className="text-sm text-muted-foreground">No changes since this register was submitted.</p> : (
            <ul className="divide-y text-sm">
              {audit.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center gap-2 py-2">
                  <span className="font-medium">{l.student}</span>
                  <StatusBadge status={l.fromStatus} /> → <StatusBadge status={l.toStatus} />
                  <span className="text-muted-foreground">“{l.reason}” — {l.changedBy.name}, {fmtDateTime(l.changedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}

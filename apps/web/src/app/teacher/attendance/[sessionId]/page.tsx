import Link from "next/link";
import { notFound } from "next/navigation";
import { ListChecks } from "lucide-react";
import { Prisma, prisma } from "@stc/db";
import { AttendanceSheet } from "@/components/teacher/attendance-sheet";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { StatusBadge } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";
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
  const quiz = await prisma.assessment.findFirst({
    where: { classId: session.classId, subjectId: session.subjectId, date: session.date, type: "QUIZ", questions: { not: Prisma.DbNull } },
    include: { _count: { select: { marks: true } } },
  });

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
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-2xl border border-primary/30 bg-accent/40 p-4 sm:flex">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><ListChecks className="size-5" aria-hidden="true" /></span>
          <div className="min-w-0 sm:flex-1">
            <p className="text-sm font-medium">{quiz ? `Quiz: ${quiz.title}` : "Class done? Check what stuck."}</p>
            <p className="text-sm text-muted-foreground">
              {quiz ? `${quiz._count.marks} response${quiz._count.marks === 1 ? "" : "s"} so far · ${quiz.status === "PUBLISHED" ? "closed" : "open"}` : "Send a 2-minute multiple-choice quiz on this lecture. It's graded automatically."}
            </p>
          </div>
          {quiz
            ? <Link href={`/teacher/assessments/${quiz.id}`} className={buttonVariants({ variant: "outline", className: "col-span-2 h-10 sm:col-auto" })}>View quiz</Link>
            : <Link href={`/teacher/assessments/quiz/new?ta=${ta.id}&date=${toIsoDay(session.date)}`} className={buttonVariants({ className: "col-span-2 h-10 sm:col-auto" })}>Create quiz</Link>}
        </div>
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

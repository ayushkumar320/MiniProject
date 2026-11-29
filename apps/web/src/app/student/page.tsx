import Link from "next/link";
import { BookOpenCheck, CalendarCheck, ClipboardList, Info, ListChecks } from "lucide-react";
import { Prisma, prisma } from "@stc/db";
import { markPercentage } from "@stc/core";
import { AnnouncementList } from "@/components/communication/announcement-list";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { requireStudent } from "@/lib/auth/session";
import { fmtDateTime, fmtDay, pct } from "@/lib/format";
import { computeIndicators } from "@/services/progress.service";
import { studentAnnouncements, studentAssignments } from "@/services/student.service";

export default async function StudentDashboard() {
  const me = await requireStudent();
  const [ind, inst, assignments, results, notices, openQuizzes] = await Promise.all([
    computeIndicators([me.studentId]).then((m) => m.get(me.studentId)!),
    prisma.institution.findUniqueOrThrow({ where: { id: me.institutionId } }),
    studentAssignments(me.studentId, me.classId),
    prisma.mark.findMany({
      where: { studentId: me.studentId, assessment: { status: "PUBLISHED" } },
      include: { assessment: { include: { subject: true } } },
      orderBy: { assessment: { publishedAt: "desc" } }, take: 4,
    }),
    studentAnnouncements(me.classId, me.institutionId, 3),
    me.classId
      ? prisma.assessment.findMany({
          where: { classId: me.classId, status: "DRAFT", questions: { not: Prisma.DbNull }, marks: { none: { studentId: me.studentId } } },
          include: { subject: true }, orderBy: { createdAt: "desc" },
        })
      : [],
  ]);
  const lowAttendance = ind.attendancePct !== null && ind.attendancePct < inst.lowAttendanceThreshold;
  const due = assignments.filter((a) => a.dueAt > new Date() && !a.submissions.length).sort((a, b) => +a.dueAt - +b.dueAt);

  return (
    <>
      <PageHeader title={`Hi, ${me.name.split(" ")[0]}`} description="Your week at a glance." />
      <div className="space-y-4">
        {lowAttendance && (
          <div role="status" className="flex gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm">
            <Info className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
            <p>
              Your attendance is <strong>{ind.attendancePct}%</strong>, below the {inst.lowAttendanceThreshold}% requirement.{" "}
              <Link href="/student/attendance" className="font-medium underline">See subject-wise attendance</Link> or talk to your teachers if you need help.
            </p>
          </div>
        )}
        {openQuizzes.map((q) => (
          <Link key={q.id} href={`/student/quizzes/${q.id}`} className="flex items-center gap-3 rounded-2xl border border-primary/30 bg-accent/50 p-4 hover:border-primary">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><ListChecks className="size-5" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1 text-sm">
              <span className="block font-medium">Quiz open: {q.title}</span>
              <span className="text-muted-foreground">{q.subject.code} · {Number(q.maxMarks)} question{Number(q.maxMarks) === 1 ? "" : "s"} · takes about {Math.max(1, Math.ceil(Number(q.maxMarks) / 2))} min</span>
            </span>
            <span className="text-sm font-medium text-primary">Start →</span>
          </Link>
        ))}
        <StatGrid>
          <StatCard label="Attendance" value={pct(ind.attendancePct)} icon={CalendarCheck} tone={lowAttendance ? "warning" : "default"} hint={`Required ${inst.lowAttendanceThreshold}%`} />
          <StatCard label="Average marks" value={pct(ind.averageMarkPct)} icon={BookOpenCheck} hint="Published results" />
          <StatCard label="Assignments done" value={pct(ind.completionPct)} icon={ClipboardList} hint={`${ind.submitted}/${ind.assignmentsDue} past-due submitted`} />
          <StatCard label="Due soon" value={due.length} icon={ClipboardList} />
        </StatGrid>
        <div className="grid gap-4 lg:grid-cols-2">
          <Section title="Upcoming assignments">
            {due.length === 0 ? <p className="text-sm text-muted-foreground">Nothing due. Nice work.</p> : (
              <ul className="divide-y">
                {due.slice(0, 5).map((a) => (
                  <li key={a.id} className="py-2.5">
                    <Link href={`/student/assignments/${a.id}`} className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-sm font-medium hover:underline">{a.title}</span>
                      <span className="text-xs text-muted-foreground">{a.subject.code} · due {fmtDateTime(a.dueAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Recent results">
            {results.length === 0 ? <p className="text-sm text-muted-foreground">No results published yet.</p> : (
              <ul className="divide-y">
                {results.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                    <span><span className="font-medium">{m.assessment.title}</span> <span className="text-muted-foreground">· {m.assessment.subject.code} · {fmtDay(m.assessment.date)}</span></span>
                    {m.isAbsent ? <StatusBadge status="ABSENT" /> : <span className="font-semibold tabular-nums">{markPercentage(Number(m.obtained), Number(m.assessment.maxMarks))}%</span>}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
        <Section title="Latest announcements" actions={<Link href="/student/announcements" className="text-sm font-medium text-primary hover:underline">View all</Link>}>
          <AnnouncementList items={notices} />
        </Section>
      </div>
    </>
  );
}

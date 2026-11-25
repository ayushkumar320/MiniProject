import Link from "next/link";
import { CalendarCheck, ClipboardList, HeartHandshake, MessagesSquare, School } from "lucide-react";
import { prisma } from "@stc/db";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { buttonVariants } from "@/components/ui/button";
import { requireTeacher } from "@/lib/auth/session";
import { fmtDateTime, parseIsoDay, todayIso } from "@/lib/format";
import { teachingAssignmentsFor } from "@/services/access";

export default async function TeacherDashboard() {
  const me = await requireTeacher();
  const tas = await teachingAssignmentsFor(me.teacherId);
  const pairs = tas.map((t) => ({ classId: t.classId, subjectId: t.subjectId }));
  const today = parseIsoDay(todayIso());
  const [takenToday, pending, flags, unread, upcoming] = await Promise.all([
    prisma.attendanceSession.findMany({ where: { takenById: me.teacherId, date: today }, select: { classId: true, subjectId: true } }),
    prisma.submission.count({ where: { status: { in: ["SUBMITTED", "LATE"] }, assignment: { OR: pairs } } }),
    prisma.progressFlag.count({ where: { status: "OPEN", student: { class: { teachingAssignments: { some: { teacherId: me.teacherId } } } } } }),
    prisma.message.count({ where: { readAt: null, senderId: { not: me.id }, conversation: { teacherId: me.id } } }),
    prisma.assignment.findMany({
      where: { createdById: me.teacherId, dueAt: { gte: new Date() } },
      include: { class: true, subject: true, _count: { select: { submissions: true } } },
      orderBy: { dueAt: "asc" }, take: 4,
    }),
  ]);
  const done = (t: (typeof tas)[number]) => takenToday.some((s) => s.classId === t.classId && s.subjectId === t.subjectId);

  return (
    <>
      <PageHeader title={`Hello, ${me.name.split(" ")[0]}`} description="Here's what needs your attention today." />
      <div className="space-y-4">
        <StatGrid>
          <StatCard label="Classes" value={tas.length} icon={School} />
          <StatCard label="To review" value={pending} icon={ClipboardList} hint={<Link className="underline" href="/teacher/assignments">Submissions</Link>} />
          <StatCard label="New warnings" value={flags} icon={HeartHandshake} tone={flags ? "warning" : "default"} hint={<Link className="underline" href="/teacher/progress">Student progress</Link>} />
          <StatCard label="Unread messages" value={unread} icon={MessagesSquare} hint={<Link className="underline" href="/teacher/messages">Messages</Link>} />
        </StatGrid>

        <Section title="Today's attendance" description="Tap a class to take attendance.">
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {tas.map((t) => (
              <li key={t.id}>
                <Link href={`/teacher/attendance/take?ta=${t.id}`} className="flex items-center gap-3 rounded-xl border p-3 hover:border-primary/40 hover:bg-accent/30">
                  <span className="grid size-10 place-items-center rounded-xl bg-accent text-accent-foreground"><CalendarCheck className="size-5" aria-hidden="true" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{t.class.name} · {t.class.section}</span>
                    <span className="block text-xs text-muted-foreground">{t.subject.code} {t.subject.name}</span>
                  </span>
                  <span className={done(t) ? "text-xs font-medium text-primary" : "text-xs text-muted-foreground"}>{done(t) ? "Done" : "Take"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Upcoming deadlines" actions={<Link href="/teacher/assignments/new" className={buttonVariants({ size: "sm" })}>New assignment</Link>}>
          {upcoming.length === 0 ? <p className="text-sm text-muted-foreground">No upcoming assignment deadlines.</p> : (
            <ul className="divide-y">
              {upcoming.map((a) => (
                <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
                  <Link href={`/teacher/assignments/${a.id}`} className="text-sm font-medium hover:underline">{a.title}</Link>
                  <span className="text-xs text-muted-foreground">{a.class.name} {a.class.section} · {a.subject.code} · due {fmtDateTime(a.dueAt)} · {a._count.submissions} submitted</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}

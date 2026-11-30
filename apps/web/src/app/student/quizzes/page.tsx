import Link from "next/link";
import { ListChecks } from "lucide-react";
import { Prisma, prisma } from "@stc/db";
import { PracticeQuiz } from "@/components/ai";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { requireStudent } from "@/lib/auth/session";
import { fmtDay } from "@/lib/format";
import { aiConfigured } from "@/lib/quiz-ai";

export default async function MyQuizzes() {
  const me = await requireStudent();
  const quizzes = me.classId
    ? await prisma.assessment.findMany({
        where: { classId: me.classId, questions: { not: Prisma.DbNull } },
        include: { subject: true, marks: { where: { studentId: me.studentId } } },
        orderBy: [{ status: "asc" }, { date: "desc" }],
      })
    : [];
  return (
    <>
      <PageHeader title="Quizzes" description="Quick quizzes your teachers set after class. One attempt each." />
      {aiConfigured() && quizzes.length > 0 && <div className="mb-4"><PracticeQuiz /></div>}
      {quizzes.length === 0 ? <EmptyState icon={ListChecks} title="No quizzes yet" description="When a teacher sets a quiz on a class, it shows up here." /> : (
        <ul className="grid gap-3 md:grid-cols-2">
          {quizzes.map((q) => {
            const m = q.marks[0];
            const open = q.status === "DRAFT";
            const state = m?.answers ? `Scored ${Number(m.obtained)}/${Number(q.maxMarks)}` : open ? "Not attempted" : m?.isAbsent ? "Missed" : "Closed";
            return (
              <li key={q.id}>
                <Link href={`/student/quizzes/${q.id}`} className="block rounded-2xl border bg-card p-4 shadow-xs hover:border-primary/40">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{q.title}</p>
                      <p className="text-sm text-muted-foreground">{q.subject.code} · {fmtDay(q.date)} · {Number(q.maxMarks)} question{Number(q.maxMarks) === 1 ? "" : "s"}</p>
                    </div>
                    <StatusBadge status={open && !m ? "OPEN" : open ? "SUBMITTED" : "PUBLISHED"} label={open ? (m ? "Submitted" : "Open") : "Closed"} />
                  </div>
                  <p className="mt-2 text-sm">{state}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

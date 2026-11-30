import { notFound } from "next/navigation";
import { prisma } from "@stc/db";
import type { QuizQuestion } from "@stc/core";
import { QuizTaker } from "@/components/quiz";
import { PageHeader } from "@/components/shared/page-header";
import { requireStudent } from "@/lib/auth/session";
import { fmtDay } from "@/lib/format";
import { aiConfigured } from "@/lib/quiz-ai";

export default async function TakeQuiz({ params }: PageProps<"/student/quizzes/[id]">) {
  const me = await requireStudent();
  const { id } = await params;
  const a = await prisma.assessment.findUnique({
    where: { id },
    include: { subject: true, marks: { where: { studentId: me.studentId } } },
  });
  if (!a || !a.questions || a.classId !== me.classId) notFound();
  const questions = a.questions as QuizQuestion[];
  const mark = a.marks[0];
  const answered = mark?.answers as number[] | undefined;
  const closed = a.status === "PUBLISHED";
  // Correct answers leave the server only after this student has answered or the quiz is closed.
  const reveal = !!answered || closed;
  return (
    <>
      <PageHeader
        title={a.title}
        description={`${a.subject.code} ${a.subject.name} · ${fmtDay(a.date)} · ${questions.length} question${questions.length === 1 ? "" : "s"}`}
        back={{ href: "/student/quizzes", label: "Quizzes" }}
      />
      {answered && (
        <p className="mb-4 rounded-2xl bg-accent px-4 py-3 text-sm text-accent-foreground">
          You scored <strong>{Number(mark!.obtained)}/{questions.length}</strong>. Correct answers are highlighted below.
        </p>
      )}
      {closed && !answered && <p className="mb-4 rounded-2xl bg-muted px-4 py-3 text-sm">This quiz closed before you attempted it. Here are the answers for revision.</p>}
      <QuizTaker
        assessmentId={a.id}
        questions={questions.map((q) => (reveal ? q : { prompt: q.prompt, options: q.options }))}
        review={reveal ? (answered ?? questions.map(() => -1)) : undefined}
        explain={aiConfigured()}
      />
    </>
  );
}

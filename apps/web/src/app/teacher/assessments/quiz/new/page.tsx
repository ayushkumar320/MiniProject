import { QuizBuilder } from "@/components/quiz";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { requireTeacher } from "@/lib/auth/session";
import { fmtDay, parseIsoDay, todayIso } from "@/lib/format";
import { aiConfigured } from "@/lib/quiz-ai";
import { teachingAssignmentsFor } from "@/services/access";

// Reached from a just-saved attendance register (?ta=&date=) or from Assessments.
export default async function NewQuiz({ searchParams }: PageProps<"/teacher/assessments/quiz/new">) {
  const me = await requireTeacher();
  const sp = await searchParams;
  const tas = await teachingAssignmentsFor(me.teacherId);
  const date = typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) && sp.date <= todayIso() ? sp.date : todayIso();
  const ta = tas.find((t) => t.id === sp.ta);
  return (
    <>
      <PageHeader
        title="Quick quiz"
        description={ta ? `Check what stuck from today's ${ta.subject.name} class. Students answer on their phones; it's graded instantly.` : "Multiple-choice, auto-graded, one mark per question."}
        back={{ href: ta ? "/teacher/attendance" : "/teacher/assessments", label: ta ? "Attendance" : "Assessments" }}
      />
      {tas.length === 0 ? <EmptyState title="No classes assigned" /> : (
        <QuizBuilder
          classes={tas.map((t) => ({ value: t.id, label: `${t.class.name} ${t.class.section} · ${t.subject.code} ${t.subject.name}` }))}
          defaultTa={ta?.id}
          defaultTitle={`Class quiz · ${fmtDay(parseIsoDay(date), "d MMM")}`}
          date={date}
          aiEnabled={aiConfigured()}
        />
      )}
    </>
  );
}

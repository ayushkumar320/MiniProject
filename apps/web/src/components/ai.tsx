"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { classInsights, practiceQuestions, summarizeStudent, type AiClassInsights, type AiSummary } from "@/actions/ai";
import { QuizTaker } from "@/components/quiz";
import { Button } from "@/components/ui/button";

type Result<T> = { ok: true; data?: T } | { ok: false; error: string };

/** Button-triggered AI call: nothing is sent until the person asks. */
function useAi<T>(run: () => Promise<Result<T>>) {
  const [data, setData] = useState<T | null>(null);
  const [pending, start] = useTransition();
  const go = () => start(async () => {
    const r = await run();
    if (!r.ok) return void toast.error(r.error, { duration: 12_000 });
    setData(r.data!);
  });
  return { data, pending, go };
}

function AiCard({ title, description, pending, hasData, onRun, cta, children }: {
  title: string; description: string; pending: boolean; hasData: boolean; onRun: () => void; cta: string; children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-primary/30 bg-accent/30 p-4 shadow-xs sm:p-5" aria-busy={pending}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-semibold"><Sparkles className="size-4 text-primary" aria-hidden="true" /> {title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <Button variant={hasData ? "outline" : "default"} className="h-10" onClick={onRun} disabled={pending}>
          {hasData ? <RefreshCw /> : <Sparkles />} {pending ? "Thinking…" : hasData ? "Regenerate" : cta}
        </Button>
      </div>
      {hasData && <div className="mt-4 space-y-3">{children}</div>}
      {hasData && <p className="mt-3 text-xs text-muted-foreground">AI-generated from the figures on this page. Check before acting on it.</p>}
    </section>
  );
}

function Bullets({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h3 className="text-sm font-medium">{title}</h3>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">{items.map((x) => <li key={x}>{x}</li>)}</ul>
    </div>
  );
}

// ───── Progress summary: staff (teacher/admin) or the student themselves ─────

export function AiSummaryCard({ studentId, audience }: { studentId: string; audience: "staff" | "student" }) {
  const { data, pending, go } = useAi<AiSummary>(() => summarizeStudent(studentId));
  const me = audience === "student";
  return (
    <AiCard
      title={me ? "Your AI study coach" : "AI summary"}
      description={me ? "A personal read of your progress, with what to focus on this week." : "Plain-language overview of this student's attendance, marks, work and warnings."}
      cta={me ? "Get my plan" : "Summarise"} pending={pending} hasData={!!data} onRun={go}
    >
      {data && (
        <>
          <p className="font-medium">{data.headline}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Bullets title={me ? "Going well" : "Strengths"} items={data.strengths} />
            <Bullets title={me ? "Needs work" : "Concerns"} items={data.concerns} />
            <Bullets title={me ? "Do this week" : "Suggested next steps"} items={data.nextSteps} />
          </div>
        </>
      )}
    </AiCard>
  );
}

// ───── Class insights (teacher) ─────

export function ClassInsightsCard({ teachingAssignmentId }: { teachingAssignmentId: string }) {
  const { data, pending, go } = useAi<AiClassInsights>(() => classInsights(teachingAssignmentId));
  return (
    <AiCard title="AI class insights" description="Who needs attention, which topics to revisit, and what to try next. Student names are not sent to the AI."
      cta="Analyse class" pending={pending} hasData={!!data} onRun={go}>
      {data && (
        <>
          <p className="font-medium">{data.headline}</p>
          {data.attention.length > 0 && (
            <div>
              <h3 className="text-sm font-medium">Needs attention</h3>
              <ul className="mt-1 divide-y rounded-xl border bg-card">
                {data.attention.map((a) => (
                  <li key={a.studentId} className="px-3 py-2 text-sm">
                    <Link href={`/teacher/progress/${a.studentId}`} className="font-medium text-primary hover:underline">{a.name}</Link>
                    <span className="text-muted-foreground"> · {a.reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Bullets title="Topics to revisit" items={data.revisit} />
            <Bullets title="Suggestions" items={data.suggestions} />
          </div>
        </>
      )}
    </AiCard>
  );
}

// ───── Practice quiz from missed questions (student) ─────

type Q = { prompt: string; options: string[]; answer: number };

export function PracticeQuiz() {
  const [set, setSet] = useState<{ questions: Q[]; basedOn: number; round: number } | null>(null);
  const [review, setReview] = useState<number[] | undefined>();
  const [pending, start] = useTransition();
  const go = () => start(async () => {
    const r = await practiceQuestions();
    if (!r.ok) return void toast.error(r.error, { duration: 12_000 });
    setReview(undefined);
    setSet((s) => ({ ...r.data!, round: (s?.round ?? 0) + 1 }));
  });
  const score = review && set ? review.filter((a, i) => a === set.questions[i]!.answer).length : 0;
  return (
    <AiCard title="Practise your weak spots" description="Fresh questions on the concepts you missed in past quizzes. Not graded, nothing is saved."
      cta="Start practice" pending={pending} hasData={!!set} onRun={go}>
      {set && (
        <>
          <p className="text-sm text-muted-foreground">Based on {set.basedOn} missed question{set.basedOn === 1 ? "" : "s"}.</p>
          {review && <p className="rounded-xl bg-card px-3 py-2 text-sm">You got <strong>{score}/{set.questions.length}</strong>. Correct answers are highlighted.</p>}
          <QuizTaker
            key={set.round}
            questions={review ? set.questions : set.questions.map(({ prompt, options }) => ({ prompt, options }))}
            review={review}
            onSubmit={setReview}
          />
        </>
      )}
    </AiCard>
  );
}

"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, Plus, Sparkles, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { explainAnswer } from "@/actions/ai";
import { createQuiz, generateQuizFromSlides, submitQuiz } from "@/actions/quiz";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Q = { prompt: string; options: string[]; answer: number };
const blank = (): Q => ({ prompt: "", options: ["", "", "", ""], answer: 0 });
const letter = (i: number) => String.fromCharCode(65 + i);

// ───── Teacher: build a quiz ─────

export function QuizBuilder({ classes, defaultTa, defaultTitle, date, aiEnabled }: {
  classes: { value: string; label: string }[]; defaultTa?: string; defaultTitle: string; date: string; aiEnabled: boolean;
}) {
  const router = useRouter();
  const [ta, setTa] = useState(defaultTa ?? classes[0]?.value ?? "");
  const [title, setTitle] = useState(defaultTitle);
  const [qs, setQs] = useState<Q[]>([blank()]);
  const [pending, start] = useTransition();
  const [generating, startGen] = useTransition();
  const generate = (form: HTMLFormElement) =>
    startGen(async () => {
      const r = await generateQuizFromSlides(new FormData(form));
      if (!r.ok) return void toast.error(r.error, { duration: 12_000 });
      // Pad to 4 option inputs so the teacher can still add a distractor while reviewing.
      const fresh = r.data!.questions.map((q) => ({ ...q, options: [...q.options, "", "", "", ""].slice(0, Math.max(4, q.options.length)) }));
      setQs((all) => [...all.filter((q) => q.prompt.trim()), ...fresh]);
      toast.success(`${fresh.length} questions drafted — review them, then publish`);
    });
  const setQ = (i: number, patch: Partial<Q>) => setQs((all) => all.map((q, j) => (j === i ? { ...q, ...patch } : q)));

  const save = () =>
    start(async () => {
      // Drop empty trailing options so a teacher can leave C/D blank for a 2–3 option question.
      const questions = qs.map((q) => {
        const kept = q.options.map((o, i) => ({ o: o.trim(), i })).filter((x) => x.o || x.i === q.answer);
        return { prompt: q.prompt, options: kept.map((x) => x.o), answer: kept.findIndex((x) => x.i === q.answer) };
      });
      const r = await createQuiz({ teachingAssignmentId: ta, title, date, questions });
      if (!r.ok) {
        const first = Object.entries(r.fieldErrors ?? {})[0];
        return void toast.error(first ? `${r.error} (${first[0]}: ${first[1]?.[0]})` : r.error);
      }
      toast.success("Quiz is live — students have been notified");
      router.push(`/teacher/assessments/${r.data!.id}`);
    });

  return (
    <div className="space-y-4">
      <div className="grid gap-4 rounded-2xl border bg-card p-4 sm:grid-cols-2 sm:p-5">
        <label className="grid gap-1.5 text-sm font-medium">Class & subject
          <NativeSelect value={ta} onChange={(e) => setTa(e.target.value)}>
            {classes.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </NativeSelect>
        </label>
        <label className="grid gap-1.5 text-sm font-medium">Quiz title
          <Input className="h-10" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        </label>
      </div>

      {aiEnabled && (
        <form
          className="grid gap-3 rounded-2xl border border-primary/30 bg-accent/40 p-4 sm:grid-cols-[minmax(0,1fr)_7rem_auto] sm:items-end sm:p-5"
          onSubmit={(e) => { e.preventDefault(); generate(e.currentTarget); }}
        >
          <div className="sm:col-span-3">
            <p className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="size-4 text-primary" aria-hidden="true" /> Generate from your lecture slides</p>
            <p className="text-sm text-muted-foreground">Upload today&apos;s PowerPoint and AI drafts the questions. You review and edit every one before students see it.</p>
          </div>
          <label className="grid gap-1.5 text-sm font-medium">Slides (.pptx)
            <Input name="file" type="file" required accept=".pptx,.txt,.md" className="h-auto py-2" />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">Questions
            <NativeSelect name="count" defaultValue="5">{[3, 5, 8, 10, 15].map((n) => <option key={n}>{n}</option>)}</NativeSelect>
          </label>
          <Button type="submit" className="h-10" disabled={generating}>
            <Sparkles /> {generating ? "Reading slides…" : "Generate quiz"}
          </Button>
        </form>
      )}

      <ol className="space-y-3">
        {qs.map((q, i) => (
          <li key={i} className="rounded-2xl border bg-card p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">Question {i + 1}</span>
              {qs.length > 1 && (
                <Button variant="ghost" size="sm" onClick={() => setQs((all) => all.filter((_, j) => j !== i))} aria-label={`Remove question ${i + 1}`}>
                  <Trash2 /> Remove
                </Button>
              )}
            </div>
            <Input className="h-10" placeholder="e.g. Which SDLC model is best for changing requirements?" value={q.prompt}
              aria-label={`Question ${i + 1} text`} maxLength={300} onChange={(e) => setQ(i, { prompt: e.target.value })} />
            <fieldset className="mt-3 grid gap-2 sm:grid-cols-2">
              <legend className="mb-2 text-xs text-muted-foreground">Options: tap the letter to mark the correct answer</legend>
              {q.options.map((o, k) => (
                <div key={k} className="flex items-center gap-2">
                  <label className="relative">
                    <input type="radio" name={`ans-${i}`} className="peer sr-only" checked={q.answer === k} onChange={() => setQ(i, { answer: k })} />
                    <span className="grid size-10 cursor-pointer place-items-center rounded-xl border text-sm font-semibold text-muted-foreground transition-colors peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50">
                      {q.answer === k ? <Check className="size-4" aria-hidden="true" /> : letter(k)}
                      <span className="sr-only">Mark option {letter(k)} correct</span>
                    </span>
                  </label>
                  <Input className="h-10" placeholder={`Option ${letter(k)}${k > 1 ? " (optional)" : ""}`} value={o} maxLength={150}
                    aria-label={`Question ${i + 1} option ${letter(k)}`}
                    onChange={(e) => setQ(i, { options: q.options.map((x, j) => (j === k ? e.target.value : x)) })} />
                </div>
              ))}
            </fieldset>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className="h-10" onClick={() => setQs((all) => [...all, blank()])} disabled={qs.length >= 30}><Plus /> Add question</Button>
        <Button className="h-10" onClick={save} disabled={pending || !ta}>{pending ? "Publishing…" : `Publish quiz (${qs.length} question${qs.length === 1 ? "" : "s"})`}</Button>
      </div>
    </div>
  );
}

// ───── Student: take a quiz / review an attempt ─────

export function QuizTaker({ assessmentId, questions, review, onSubmit, explain }: {
  /** Omit for a practice set: answers are handed to onSubmit instead of being graded on the server. */
  assessmentId?: string;
  onSubmit?: (answers: number[]) => void;
  /** Offer an AI explanation on each missed question once answers are revealed. */
  explain?: boolean;
  questions: { prompt: string; options: string[]; answer?: number }[];
  /** Present once submitted: the student's choices (answers are revealed alongside). */
  review?: number[];
}) {
  const router = useRouter();
  const [picked, setPicked] = useState<number[]>(() => review ?? questions.map(() => -1));
  const [pending, start] = useTransition();
  const done = !!review;
  const unanswered = picked.filter((p) => p < 0).length;

  const submit = () =>
    start(async () => {
      if (!assessmentId) return void onSubmit?.(picked);
      const r = await submitQuiz({ assessmentId, answers: picked });
      if (!r.ok) return void toast.error(r.error);
      toast.success(`Submitted — you scored ${r.data!.score}/${r.data!.total}`);
      router.refresh();
    });

  return (
    <div className="space-y-3">
      <ol className="space-y-3">
        {questions.map((q, i) => (
          <li key={i} className="rounded-2xl border bg-card p-4 sm:p-5">
            <fieldset>
              <legend className="mb-3 text-sm font-medium"><span className="text-muted-foreground">{i + 1}.</span> {q.prompt}</legend>
              <div className="grid gap-2">
                {q.options.map((o, k) => {
                  const chosen = picked[i] === k;
                  const correct = done && q.answer === k;
                  const wrong = done && chosen && q.answer !== k;
                  return (
                    <label key={k} className={cn(
                      "flex min-h-11 items-center gap-3 rounded-xl border px-3 py-2 text-sm transition-colors",
                      !done && "cursor-pointer hover:bg-accent/40 has-checked:border-primary has-checked:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                      correct && "border-primary bg-accent",
                      wrong && "border-destructive bg-destructive/10",
                    )}>
                      <input type="radio" name={`q-${i}`} className="sr-only" checked={chosen} disabled={done}
                        onChange={() => setPicked((p) => p.map((x, j) => (j === i ? k : x)))} />
                      <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg border text-xs font-semibold", chosen && !done && "border-primary bg-primary text-primary-foreground")}>
                        {letter(k)}
                      </span>
                      <span className="flex-1">{o}</span>
                      {correct && <span className="inline-flex items-center gap-1 text-xs font-medium text-primary"><Check className="size-4" aria-hidden="true" />Correct answer</span>}
                      {wrong && <span className="inline-flex items-center gap-1 text-xs font-medium text-destructive"><X className="size-4" aria-hidden="true" />Your answer</span>}
                    </label>
                  );
                })}
              </div>
              {explain && assessmentId && done && picked[i] !== q.answer && <Explain assessmentId={assessmentId} index={i} />}
            </fieldset>
          </li>
        ))}
      </ol>
      {!done && (
        <div className="sticky bottom-[calc(var(--bottom-nav-height)+env(safe-area-inset-bottom)+0.5rem)] flex items-center justify-between gap-3 rounded-2xl border bg-card/95 p-2.5 pl-4 shadow-sm backdrop-blur md:bottom-4">
          <p className="min-w-0 text-xs text-muted-foreground sm:text-sm" aria-live="polite">
            {unanswered ? `${picked.length - unanswered}/${picked.length} answered` : "All answered"}<span className="hidden sm:inline"> · one attempt only</span>
          </p>
          <Button className="h-10 shrink-0" onClick={submit} disabled={pending}>{pending ? "Submitting…" : "Submit"}</Button>
        </div>
      )}
    </div>
  );
}

function Explain({ assessmentId, index }: { assessmentId: string; index: number }) {
  const [text, setText] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (text) return <p className="mt-3 rounded-xl bg-accent/50 px-3 py-2 text-sm whitespace-pre-line" aria-live="polite">{text}</p>;
  return (
    <Button variant="ghost" size="sm" className="mt-2" disabled={pending}
      onClick={() => start(async () => {
        const r = await explainAnswer(assessmentId, index);
        if (!r.ok) return void toast.error(r.error, { duration: 12_000 });
        setText(r.data!.explanation);
      })}>
      <Sparkles /> {pending ? "Explaining…" : "Explain this answer"}
    </Button>
  );
}

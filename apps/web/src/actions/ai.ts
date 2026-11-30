"use server";
// AI helpers for teachers and students. Nothing here writes to the database: every result is advice
// shown on screen for a person to act on. Names are never sent to the model; students are
// "the student" or an anonymous label that is mapped back to a name on the server.
import { z } from "zod";
import { Prisma, prisma } from "@stc/db";
import { ruleLabels, type QuizQuestion } from "@stc/core";
import { runAction, UserError, type ActionResult } from "@/lib/action";
import { assertRole } from "@/lib/auth/session";
import { askAI, pickQuestions } from "@/lib/quiz-ai";
import { assertTeachingAssignment, staffForStudent } from "@/services/access";
import { computeIndicators } from "@/services/progress.service";

const line = z.string().trim().min(1).max(400);
// Lenient list: keep the usable strings, trim overlong ones, cap the count. One bad item shouldn't drop the rest.
const list = z.array(z.unknown()).catch([]).transform((a) =>
  a.flatMap((x) => (typeof x === "string" && x.trim() ? [x.trim().slice(0, 400)] : [])).slice(0, 5));
const pick = <S extends z.ZodType>(schema: S) => (j: unknown) => {
  const r = schema.safeParse(j);
  return r.success ? (r.data as z.output<S>) : null;
};
const json = (shape: string) => `Respond with only JSON: ${shape}`;
const fmt = (v: number | null) => (v === null ? "no data" : `${v}%`);

/** Questions a student missed (wrong or skipped) on quizzes whose answers they may see. */
async function missedQuestions(studentId: string, classId: string, subjectId?: string) {
  const quizzes = await prisma.assessment.findMany({
    where: { classId, subjectId, questions: { not: Prisma.DbNull } },
    include: { subject: { select: { code: true } }, marks: { where: { studentId } } },
    orderBy: { date: "desc" },
    take: 15,
  });
  return quizzes.flatMap((a) => {
    const answers = a.marks[0]?.answers as number[] | undefined;
    if (!answers && a.status !== "PUBLISHED") return []; // still open and not attempted: answers stay hidden
    return (a.questions as QuizQuestion[])
      .filter((q, i) => answers?.[i] !== q.answer)
      .map((q) => ({ subject: a.subject.code, ...q }));
  });
}

// ───── Progress summary (staff view and student view) ─────

const summarySchema = z.object({ headline: line, strengths: list, concerns: list, nextSteps: list });
export type AiSummary = z.output<typeof summarySchema>;

export async function summarizeStudent(studentId: string): Promise<ActionResult<AiSummary>> {
  return runAction(z.object({ studentId: z.string().min(1) }), { studentId }, async () => {
    const me = await assertRole("TEACHER", "ADMIN", "STUDENT");
    const forStudent = me.role === "STUDENT";
    if (forStudent && me.studentProfile?.id !== studentId) throw new UserError("You can only view your own summary.");
    if (!forStudent) await staffForStudent(studentId);

    const s = await prisma.studentProfile.findUniqueOrThrow({ where: { id: studentId }, include: { user: { include: { institution: true } } } });
    const [ind, flags, missed] = await Promise.all([
      computeIndicators([studentId]).then((m) => m.get(studentId)!),
      prisma.progressFlag.findMany({ where: { studentId, status: { in: ["OPEN", "IN_REVIEW"] } }, include: { rule: true } }),
      s.classId ? missedQuestions(studentId, s.classId) : [],
    ]);
    const inst = s.user.institution;
    const data = [
      `Attendance: ${fmt(ind.attendancePct)} over ${ind.sessions} sessions (${ind.absent} absent, ${ind.late} late). Required: ${inst.lowAttendanceThreshold}%.`,
      `Average marks: ${fmt(ind.averageMarkPct)}.`,
      `Assignments: ${ind.submitted} of ${ind.assignmentsDue} past-due submitted.`,
      `Assessments, oldest first: ${ind.trend.map((t) => `${t.subject} "${t.label}" ${t.pct}%`).join("; ") || "none yet"}.`,
      `Open warnings: ${flags.map((f) => `${ruleLabels[f.rule.kind]} (${f.explanation})`).join("; ") || "none"}.`,
      `Quiz questions missed: ${missed.slice(0, 15).map((q) => `[${q.subject}] ${q.prompt}`).join(" | ") || "none"}.`,
    ].join("\n");
    const voice = forStudent
      ? "Write to the student directly (\"you\"), warm and encouraging but honest. Next steps are concrete study actions they can take this week, naming the topics they missed."
      : "Write for their teacher, factual and brief. Concerns cite the numbers. Next steps are concrete actions the teacher can take (a conversation, extra practice on a named topic, contacting a mentor).";
    const text = `You summarise a college student's academic progress. ${voice}
Base every point only on the data below; do not invent facts. If there is little data, say so. Each item under 200 characters, at most 4 items per list; headline is one sentence.
${json('{"headline":"...","strengths":["..."],"concerns":["..."],"nextSteps":["..."]}')}

Data:
${data}`;
    return askAI(text, pick(summarySchema), "Couldn't write the summary.");
  });
}

// ───── Class insights (teacher) ─────

const insightSchema = z.object({
  headline: line,
  attention: z.array(z.unknown()).catch([]).transform((a) =>
    a.flatMap((x) => { const r = z.object({ id: z.string(), reason: line }).safeParse(x); return r.success ? [r.data] : []; }).slice(0, 8)),
  revisit: list,
  suggestions: list,
});
export type AiClassInsights = Omit<z.output<typeof insightSchema>, "attention"> & { attention: { name: string; studentId: string; reason: string }[] };

export async function classInsights(teachingAssignmentId: string): Promise<ActionResult<AiClassInsights>> {
  return runAction(z.object({ id: z.string().min(1) }), { id: teachingAssignmentId }, async () => {
    const me = await assertRole("TEACHER");
    const ta = await assertTeachingAssignment(me.teacherProfile!.id, teachingAssignmentId);
    const students = await prisma.studentProfile.findMany({
      where: { classId: ta.classId, user: { isActive: true } }, include: { user: { select: { name: true } } }, orderBy: { rollNumber: "asc" },
    });
    if (!students.length) throw new UserError("No students in this class yet.");
    const [ind, flags, quizzes] = await Promise.all([
      computeIndicators(students.map((s) => s.id), ta.subjectId),
      prisma.progressFlag.findMany({ where: { studentId: { in: students.map((s) => s.id) }, status: { in: ["OPEN", "IN_REVIEW"] } }, include: { rule: true } }),
      prisma.assessment.findMany({
        where: { classId: ta.classId, subjectId: ta.subjectId, questions: { not: Prisma.DbNull } },
        include: { marks: { select: { answers: true } } }, orderBy: { date: "desc" }, take: 10,
      }),
    ]);
    const label = (i: number) => `S${i + 1}`; // anonymous id the model sees
    const roster = students.map((s, i) => {
      const x = ind.get(s.id)!;
      const f = flags.filter((g) => g.studentId === s.id).map((g) => ruleLabels[g.rule.kind]);
      return `${label(i)}: attendance ${fmt(x.attendancePct)}, average ${fmt(x.averageMarkPct)}, assignments ${x.submitted}/${x.assignmentsDue}${f.length ? `, warnings: ${f.join(", ")}` : ""}`;
    });
    // Per-question share of attempts that got it wrong.
    const hard = quizzes.flatMap((a) => {
      const attempts = a.marks.map((m) => m.answers as number[] | null).filter((x): x is number[] => !!x);
      if (!attempts.length) return [];
      return (a.questions as QuizQuestion[]).map((q, i) => ({ prompt: q.prompt, wrong: Math.round((attempts.filter((x) => x[i] !== q.answer).length / attempts.length) * 100) }));
    }).filter((q) => q.wrong >= 40).sort((a, b) => b.wrong - a.wrong).slice(0, 10);

    const text = `You help a college teacher understand their ${ta.subject.name} class. Students are identified only by ids like S1.
Using only the data below: a one-sentence headline; up to 6 students needing attention (id + reason citing their numbers, most urgent first); up to 4 topics to revisit (from the most-missed quiz questions); up to 4 practical teaching suggestions. Each item under 200 characters.
${json('{"headline":"...","attention":[{"id":"S3","reason":"..."}],"revisit":["..."],"suggestions":["..."]}')}

Students:
${roster.join("\n")}

Most-missed quiz questions (% of attempts wrong):
${hard.map((q) => `${q.wrong}%: ${q.prompt}`).join("\n") || "no quiz data"}`;
    const out = await askAI(text, pick(insightSchema), "Couldn't analyse the class.");
    return {
      ...out,
      attention: out.attention.flatMap((a) => {
        const i = Number(a.id.replace(/^S/i, "")) - 1;
        const s = students[i];
        return s ? [{ name: s.user.name, studentId: s.id, reason: a.reason.replace(/\bS\d+\b/g, s.user.name) }] : [];
      }),
    };
  });
}

// ───── Explain a quiz answer (student) ─────

export async function explainAnswer(assessmentId: string, index: number): Promise<ActionResult<{ explanation: string }>> {
  return runAction(z.object({ assessmentId: z.string().min(1), index: z.number().int().min(0) }), { assessmentId, index }, async () => {
    const me = await assertRole("STUDENT");
    const a = await prisma.assessment.findUnique({
      where: { id: assessmentId },
      include: { subject: true, marks: { where: { studentId: me.studentProfile!.id } } },
    });
    if (!a || !a.questions || a.classId !== me.studentProfile!.classId) throw new UserError("Quiz not found.");
    const answers = a.marks[0]?.answers as number[] | undefined;
    if (!answers && a.status !== "PUBLISHED") throw new UserError("Submit the quiz first.");
    const q = (a.questions as QuizQuestion[])[index];
    if (!q) throw new UserError("Question not found.");
    const chosen = answers?.[index];
    const text = `You are a patient ${a.subject.name} tutor. Explain to a college student why the correct answer is right${chosen !== undefined && chosen >= 0 && chosen !== q.answer ? " and why their choice is not" : ""}, in under 120 words, plain language, no preamble.
Question: ${q.prompt}
Options: ${q.options.map((o, i) => `${String.fromCharCode(65 + i)}) ${o}`).join("  ")}
Correct: ${String.fromCharCode(65 + q.answer)}${chosen !== undefined && chosen >= 0 ? `\nStudent chose: ${String.fromCharCode(65 + chosen)}` : ""}
${json('{"explanation":"..."}')}`;
    return askAI(text, pick(z.object({ explanation: z.string().trim().min(1).max(1500) })), "Couldn't explain this one.");
  });
}

// ───── Practice quiz from weak spots (student) ─────

export async function practiceQuestions(): Promise<ActionResult<{ questions: QuizQuestion[]; basedOn: number }>> {
  return runAction(z.object({}), {}, async () => {
    const me = await assertRole("STUDENT");
    const classId = me.studentProfile!.classId;
    if (!classId) throw new UserError("You're not in a class yet.");
    const missed = await missedQuestions(me.studentProfile!.id, classId);
    if (!missed.length) throw new UserError("No missed quiz questions to practise yet. Take a quiz first, or great job!");
    const count = 5;
    const text = `You write practice questions for a college student. Below are quiz questions they got wrong. Write exactly ${count} NEW multiple-choice questions that test the same underlying concepts from a different angle. Do not copy or lightly reword the originals.
Rules: 4 options each, exactly one correct, plausible distractors, vary the position of the correct option, each question under 200 characters, each option under 100 characters.
${json('{"questions":[{"prompt":"...","options":["...","...","...","..."],"answer":<0-based index of the correct option>}]}')}

Missed questions:
${missed.slice(0, 20).map((q) => `[${q.subject}] ${q.prompt} (answer: ${q.options[q.answer]})`).join("\n")}`;
    const questions = await askAI(text, (j) => pickQuestions(j, count), "Couldn't create practice questions.");
    return { questions, basedOn: missed.length };
  });
}

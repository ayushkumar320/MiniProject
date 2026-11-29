"use server";
// Post-class MCQ quizzes. A quiz is an Assessment (type QUIZ) with `questions`, so marks,
// results, progress flags and reports all work unchanged. Open while DRAFT; publishing closes it.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@stc/db";
import { gradeQuiz, quizAttemptSchema, quizSchema, type QuizQuestion } from "@stc/core";
import { runAction, toActionError, UserError, type ActionResult } from "@/lib/action";
import { generateQuestions, pptxText } from "@/lib/quiz-ai";
import { MAX_UPLOAD_BYTES } from "@/lib/storage";
import { assertRole } from "@/lib/auth/session";
import { parseIsoDay, todayIso } from "@/lib/format";
import { assertTeachingAssignment, assertTeaches } from "@/services/access";
import { notify, studentUserIdsInClass } from "@/services/audit";
import { evaluateClass } from "@/services/progress.service";

export async function createQuiz(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(quizSchema, input, async (v) => {
    const me = await assertRole("TEACHER");
    const ta = await assertTeachingAssignment(me.teacherProfile!.id, v.teachingAssignmentId);
    if (v.date > todayIso()) throw new UserError("A quiz can't be dated in the future.");
    const a = await prisma.assessment.create({
      data: {
        classId: ta.classId, subjectId: ta.subjectId, createdById: me.teacherProfile!.id,
        title: v.title, type: "QUIZ", date: parseIsoDay(v.date), maxMarks: v.questions.length, questions: v.questions,
      },
    });
    await notify(await studentUserIdsInClass(ta.classId), "New quiz", `${ta.subject.code}: ${v.title} (${v.questions.length} questions)`, `/student/quizzes/${a.id}`);
    revalidatePath("/teacher", "layout");
    return { id: a.id };
  });
}

/** Close the quiz: students who didn't attempt are marked absent, then results are published. */
export async function closeQuiz(id: string): Promise<ActionResult> {
  return runAction(z.object({ id: z.string().min(1) }), { id }, async () => {
    const me = await assertRole("TEACHER");
    const a = await prisma.assessment.findUnique({ where: { id }, include: { marks: { select: { studentId: true } } } });
    if (!a || !a.questions) throw new UserError("Quiz not found.");
    await assertTeaches(me.teacherProfile!.id, a.classId, a.subjectId);
    if (a.status === "PUBLISHED") throw new UserError("This quiz is already closed.");
    const attempted = new Set(a.marks.map((m) => m.studentId));
    const roster = await prisma.studentProfile.findMany({ where: { classId: a.classId, user: { isActive: true } }, select: { id: true } });
    await prisma.$transaction([
      prisma.mark.createMany({
        data: roster.filter((s) => !attempted.has(s.id)).map((s) => ({ assessmentId: a.id, studentId: s.id, isAbsent: true })),
      }),
      prisma.assessment.update({ where: { id: a.id }, data: { status: "PUBLISHED", publishedAt: new Date() } }),
    ]);
    await notify(await studentUserIdsInClass(a.classId), "Quiz results published", `${a.title} results are now available.`, "/student/results");
    await evaluateClass(a.classId);
    revalidatePath("/teacher", "layout");
    return undefined;
  });
}

export async function submitQuiz(input: unknown): Promise<ActionResult<{ score: number; total: number }>> {
  return runAction(quizAttemptSchema, input, async (v) => {
    const me = await assertRole("STUDENT");
    const studentId = me.studentProfile!.id;
    const a = await prisma.assessment.findUnique({ where: { id: v.assessmentId } });
    if (!a || !a.questions || a.classId !== me.studentProfile!.classId) throw new UserError("Quiz not found.");
    if (a.status === "PUBLISHED") throw new UserError("This quiz has closed.");
    const questions = a.questions as QuizQuestion[];
    if (v.answers.length !== questions.length) throw new UserError("Answer list doesn't match the quiz.");
    const score = gradeQuiz(questions, v.answers);
    // One attempt per student: the unique (assessmentId, studentId) index rejects a second one.
    const exists = await prisma.mark.findUnique({ where: { assessmentId_studentId: { assessmentId: a.id, studentId } } });
    if (exists) throw new UserError("You've already submitted this quiz.");
    await prisma.mark.create({ data: { assessmentId: a.id, studentId, obtained: score, answers: v.answers } });
    revalidatePath("/student", "layout");
    revalidatePath("/teacher", "layout");
    return { score, total: questions.length };
  });
}

/** Draft MCQs from uploaded slides (.pptx) or notes (.txt/.md). Returned to the builder for the teacher to review — nothing is saved. */
export async function generateQuizFromSlides(formData: FormData): Promise<ActionResult<{ questions: QuizQuestion[] }>> {
  try {
    await assertRole("TEACHER");
    const file = formData.get("file");
    const count = Math.min(15, Math.max(3, Number(formData.get("count")) || 5));
    if (!(file instanceof File) || file.size === 0) throw new UserError("Choose a .pptx file.");
    if (file.size > MAX_UPLOAD_BYTES) throw new UserError("File is larger than 10 MB.");
    const name = file.name.toLowerCase();
    const buf = Buffer.from(await file.arrayBuffer());
    const material = name.endsWith(".pptx") ? pptxText(buf) : /\.(txt|md)$/.test(name) ? buf.toString("utf8") : null;
    if (material === null) throw new UserError("Upload a PowerPoint (.pptx) or a text file. For old .ppt files, save as .pptx first.");
    if (material.replace(/Slide \d+:|\s/g, "").length < 200) throw new UserError("Not enough text in those slides to write questions from.");
    return { ok: true, data: { questions: await generateQuestions(material, count) } };
  } catch (e) {
    return toActionError(e);
  }
}

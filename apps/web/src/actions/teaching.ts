"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma, type AttendanceStatus } from "@stc/db";
import { assessmentSchema, assignmentSchema, attendanceSchema, marksSchema, reviewSubmissionSchema } from "@stc/core";
import { runAction, toActionError, UserError, type ActionResult } from "@/lib/action";
import { assertRole } from "@/lib/auth/session";
import { parseIsoDay, todayIso } from "@/lib/format";
import { storeUpload } from "@/lib/storage";
import { assertTeachingAssignment, assertTeaches } from "@/services/access";
import { audit, notify, studentUserIdsInClass } from "@/services/audit";
import { evaluateClass } from "@/services/progress.service";

async function teacher() {
  const u = await assertRole("TEACHER");
  return { ...u, teacherId: u.teacherProfile!.id };
}

// ───── Attendance ─────

export async function saveAttendance(input: unknown): Promise<ActionResult<{ sessionId: string }>> {
  return runAction(attendanceSchema, input, async (v) => {
    const me = await teacher();
    const ta = await assertTeachingAssignment(me.teacherId, v.teachingAssignmentId);
    if (v.date > todayIso()) throw new UserError("Attendance can't be marked for a future date.");
    const roster = new Set(
      (await prisma.studentProfile.findMany({ where: { classId: ta.classId }, select: { id: true } })).map((s) => s.id),
    );
    if (v.records.some((r) => !roster.has(r.studentId))) throw new UserError("A student is not enrolled in this class.");

    const date = parseIsoDay(v.date);
    const existing = await prisma.attendanceSession.findUnique({
      where: { classId_subjectId_date: { classId: ta.classId, subjectId: ta.subjectId, date } },
      include: { records: true },
    });

    let sessionId: string;
    if (!existing) {
      const s = await prisma.attendanceSession.create({
        data: {
          classId: ta.classId,
          subjectId: ta.subjectId,
          date,
          takenById: me.teacherId,
          records: { create: v.records.map((r) => ({ studentId: r.studentId, status: r.status })) },
        },
      });
      sessionId = s.id;
    } else {
      const changes = v.records.flatMap((r) => {
        const rec = existing.records.find((x) => x.studentId === r.studentId);
        return rec && rec.status !== r.status ? [{ rec, to: r.status as AttendanceStatus }] : [];
      });
      if (changes.length && !v.reason) throw new UserError("Give a reason for changing recorded attendance.");
      const added = v.records.filter((r) => !existing.records.some((x) => x.studentId === r.studentId));
      await prisma.$transaction([
        ...changes.flatMap(({ rec, to }) => [
          prisma.attendanceRecord.update({ where: { id: rec.id }, data: { status: to } }),
          prisma.attendanceAuditLog.create({
            data: { recordId: rec.id, changedById: me.id, fromStatus: rec.status, toStatus: to, reason: v.reason },
          }),
        ]),
        ...added.map((r) =>
          prisma.attendanceRecord.create({ data: { sessionId: existing.id, studentId: r.studentId, status: r.status } }),
        ),
        prisma.attendanceSession.update({ where: { id: existing.id }, data: { updatedAt: new Date() } }),
      ]);
      sessionId = existing.id;
    }
    await evaluateClass(ta.classId);
    revalidatePath("/teacher", "layout");
    return { sessionId };
  });
}

// ───── Assessments & marks ─────

export async function createAssessment(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(assessmentSchema, input, async (v) => {
    const me = await teacher();
    const ta = await assertTeachingAssignment(me.teacherId, v.teachingAssignmentId);
    const a = await prisma.assessment.create({
      data: {
        classId: ta.classId,
        subjectId: ta.subjectId,
        createdById: me.teacherId,
        title: v.title,
        type: v.type,
        date: parseIsoDay(v.date),
        maxMarks: v.maxMarks,
      },
    });
    revalidatePath("/teacher", "layout");
    return { id: a.id };
  });
}

async function ownedAssessment(teacherId: string, assessmentId: string) {
  const a = await prisma.assessment.findUnique({ where: { id: assessmentId }, include: { marks: true } });
  if (!a) throw new UserError("Assessment not found.");
  await assertTeaches(teacherId, a.classId, a.subjectId);
  return a;
}

export async function updateAssessment(id: string, input: unknown): Promise<ActionResult> {
  return runAction(assessmentSchema.omit({ teachingAssignmentId: true }), input, async (v) => {
    const me = await teacher();
    const a = await ownedAssessment(me.teacherId, id);
    if (a.status === "PUBLISHED") throw new UserError("Published assessments can't be edited.");
    if (a.marks.some((m) => m.obtained !== null && Number(m.obtained) > v.maxMarks))
      throw new UserError("Some entered marks exceed the new maximum.");
    await prisma.assessment.update({
      where: { id },
      data: { title: v.title, type: v.type, date: parseIsoDay(v.date), maxMarks: v.maxMarks },
    });
    revalidatePath("/teacher", "layout");
  });
}

export async function saveMarks(input: unknown, publish: boolean): Promise<ActionResult> {
  return runAction(marksSchema, input, async (v) => {
    const me = await teacher();
    const a = await ownedAssessment(me.teacherId, v.assessmentId);
    const max = Number(a.maxMarks);
    const roster = new Set(
      (await prisma.studentProfile.findMany({ where: { classId: a.classId }, select: { id: true } })).map((s) => s.id),
    );
    for (const m of v.marks) {
      if (!roster.has(m.studentId)) throw new UserError("A student is not enrolled in this class.");
      if (m.obtained !== null && m.obtained > max) throw new UserError(`Marks can't exceed ${max}.`);
    }
    const willBePublished = publish || a.status === "PUBLISHED";
    if (willBePublished && v.marks.some((m) => !m.isAbsent && m.obtained === null))
      throw new UserError("Enter marks for every student (or mark them absent) before publishing.");

    const changed = v.marks.filter((m) => {
      const old = a.marks.find((x) => x.studentId === m.studentId);
      const oldVal = old?.obtained === null || old?.obtained === undefined ? null : Number(old.obtained);
      return !old || oldVal !== (m.isAbsent ? null : m.obtained) || old.isAbsent !== m.isAbsent || (old.feedback ?? undefined) !== m.feedback;
    });
    if (a.status === "PUBLISHED" && changed.length && !v.reason)
      throw new UserError("Give a reason for changing published marks.");

    await prisma.$transaction(async (tx) => {
      for (const m of changed) {
        const old = a.marks.find((x) => x.studentId === m.studentId);
        const data = { obtained: m.isAbsent ? null : m.obtained, isAbsent: m.isAbsent, feedback: m.feedback ?? null };
        const saved = await tx.mark.upsert({
          where: { assessmentId_studentId: { assessmentId: a.id, studentId: m.studentId } },
          create: { assessmentId: a.id, studentId: m.studentId, ...data },
          update: data,
        });
        if (a.status === "PUBLISHED")
          await audit(me.id, "mark.update", "Mark", saved.id,
            old ? { obtained: old.obtained === null ? null : Number(old.obtained), isAbsent: old.isAbsent } : undefined,
            { obtained: data.obtained, isAbsent: data.isAbsent, reason: v.reason ?? null }, tx);
      }
      if (publish && a.status === "DRAFT")
        await tx.assessment.update({ where: { id: a.id }, data: { status: "PUBLISHED", publishedAt: new Date() } });
    });

    if (publish && a.status === "DRAFT") {
      await notify(await studentUserIdsInClass(a.classId), "Results published", `${a.title} results are now available.`, "/student/results");
    }
    if (willBePublished) await evaluateClass(a.classId);
    revalidatePath("/teacher", "layout");
  });
}

export async function deleteAssessment(id: string): Promise<ActionResult> {
  return runAction(z.object({ id: z.string().min(1) }), { id }, async () => {
    const me = await teacher();
    const a = await ownedAssessment(me.teacherId, id);
    if (a.status === "PUBLISHED") throw new UserError("Published assessments can't be deleted.");
    await prisma.assessment.delete({ where: { id } });
    revalidatePath("/teacher", "layout");
  });
}

// ───── Assignments ─────

export async function createAssignment(formData: FormData): Promise<ActionResult> {
  const fields = Object.fromEntries(["teachingAssignmentId", "title", "description", "dueAt"].map((k) => [k, formData.get(k)]));
  const result = await runAction(assignmentSchema, fields, async (v) => {
    const me = await teacher();
    const ta = await assertTeachingAssignment(me.teacherId, v.teachingAssignmentId);
    const dueAt = new Date(v.dueAt);
    if (Number.isNaN(dueAt.getTime())) throw new UserError("Enter a valid due date and time.");
    const file = formData.get("attachment");
    const stored = file instanceof File && file.size > 0 ? await storeUpload(file, me.id) : null;
    const a = await prisma.assignment.create({
      data: {
        classId: ta.classId,
        subjectId: ta.subjectId,
        createdById: me.teacherId,
        title: v.title,
        description: v.description,
        dueAt,
        attachmentId: stored?.id ?? null,
      },
    });
    await notify(await studentUserIdsInClass(ta.classId), "New assignment", `${ta.subject.name}: ${v.title}`, `/student/assignments/${a.id}`);
    return a.id;
  });
  if (!result.ok) return result;
  revalidatePath("/teacher", "layout");
  redirect(`/teacher/assignments/${result.data}`);
}

export async function reviewSubmission(input: unknown): Promise<ActionResult> {
  return runAction(reviewSubmissionSchema, input, async (v) => {
    const me = await teacher();
    const s = await prisma.submission.findUnique({
      where: { id: v.submissionId },
      include: { assignment: true, student: { select: { userId: true } } },
    });
    if (!s) throw new UserError("Submission not found.");
    await assertTeaches(me.teacherId, s.assignment.classId, s.assignment.subjectId);
    await prisma.submission.update({
      where: { id: s.id },
      data: { status: "REVIEWED", feedback: v.feedback || null, reviewedAt: new Date(), reviewedById: me.id },
    });
    await notify([s.student.userId], "Assignment reviewed", `Feedback is ready for ${s.assignment.title}.`, `/student/assignments/${s.assignmentId}`);
    revalidatePath("/teacher", "layout");
  });
}

// ───── Student submission ─────

export async function submitAssignment(formData: FormData): Promise<ActionResult> {
  try {
    const me = await assertRole("STUDENT");
    const studentId = me.studentProfile!.id;
    const assignmentId = String(formData.get("assignmentId") ?? "");
    const a = await prisma.assignment.findUnique({ where: { id: assignmentId } });
    if (!a || a.classId !== me.studentProfile!.classId) throw new UserError("Assignment not found.");
    const prev = await prisma.submission.findUnique({ where: { assignmentId_studentId: { assignmentId, studentId } } });
    if (prev?.status === "REVIEWED") throw new UserError("This submission has already been reviewed.");
    const file = formData.get("file");
    if (!(file instanceof File)) throw new UserError("Choose a file to upload.");
    const stored = await storeUpload(file, me.id);
    const now = new Date();
    const isLate = now > a.dueAt;
    const data = { fileId: stored.id, submittedAt: now, isLate, status: isLate ? ("LATE" as const) : ("SUBMITTED" as const) };
    await prisma.submission.upsert({
      where: { assignmentId_studentId: { assignmentId, studentId } },
      create: { assignmentId, studentId, ...data },
      update: data,
    });
    revalidatePath("/student", "layout");
    return { ok: true, message: isLate ? "Submitted after the deadline (marked late)." : "Submitted on time." };
  } catch (e) {
    return toActionError(e);
  }
}

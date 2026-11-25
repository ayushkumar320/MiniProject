"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@stc/db";
import { flagReviewSchema, interventionSchema } from "@stc/core";
import { runAction, UserError, type ActionResult } from "@/lib/action";
import { assertRole } from "@/lib/auth/session";
import { parseIsoDay } from "@/lib/format";
import { assertTeacherCanSeeStudent, teacherStudentIds } from "@/services/access";
import { audit } from "@/services/audit";
import { evaluateProgress } from "@/services/progress.service";

/** Teachers act on students in their classes; admins on any student in their institution. */
async function staffForStudent(studentId: string) {
  const me = await assertRole("TEACHER", "ADMIN");
  if (me.role === "TEACHER") await assertTeacherCanSeeStudent(me.teacherProfile!.id, studentId);
  else {
    const ok = await prisma.studentProfile.count({ where: { id: studentId, user: { institutionId: me.institutionId } } });
    if (!ok) throw new UserError("Student not found.");
  }
  return me;
}

export async function reviewFlag(input: unknown): Promise<ActionResult> {
  return runAction(flagReviewSchema, input, async (v) => {
    const flag = await prisma.progressFlag.findUnique({ where: { id: v.flagId } });
    if (!flag) throw new UserError("Flag not found.");
    const me = await staffForStudent(flag.studentId);
    await prisma.progressFlag.update({
      where: { id: flag.id },
      data: { status: v.status, reviewNote: v.reviewNote ?? flag.reviewNote, reviewedById: me.id, reviewedAt: new Date() },
    });
    await audit(me.id, "flag.review", "ProgressFlag", flag.id, { status: flag.status }, { status: v.status, note: v.reviewNote ?? null });
    revalidatePath("/", "layout");
  });
}

export async function addIntervention(input: unknown): Promise<ActionResult> {
  return runAction(interventionSchema, input, async (v) => {
    const me = await staffForStudent(v.studentId);
    if (v.flagId) {
      const f = await prisma.progressFlag.findUnique({ where: { id: v.flagId } });
      if (!f || f.studentId !== v.studentId) throw new UserError("Flag does not belong to this student.");
      if (f.status === "OPEN")
        await prisma.progressFlag.update({ where: { id: f.id }, data: { status: "IN_REVIEW", reviewedById: me.id, reviewedAt: new Date() } });
    }
    await prisma.intervention.create({
      data: {
        studentId: v.studentId,
        flagId: v.flagId ?? null,
        recordedById: me.id,
        type: v.type,
        notes: v.notes,
        followUpDate: v.followUpDate ? parseIsoDay(v.followUpDate) : null,
      },
    });
    revalidatePath("/", "layout");
  });
}

export async function completeIntervention(id: string): Promise<ActionResult> {
  return runAction(z.object({ id: z.string().min(1) }), { id }, async () => {
    const i = await prisma.intervention.findUnique({ where: { id } });
    if (!i) throw new UserError("Not found.");
    await staffForStudent(i.studentId);
    await prisma.intervention.update({ where: { id }, data: { completedAt: new Date() } });
    revalidatePath("/", "layout");
  });
}

export async function runTeacherEvaluation(): Promise<ActionResult<{ evaluated: number; created: number }>> {
  return runAction(z.object({}), {}, async () => {
    const me = await assertRole("TEACHER");
    const r = await evaluateProgress(me.institutionId, await teacherStudentIds(me.teacherProfile!.id));
    revalidatePath("/teacher", "layout");
    return r;
  });
}

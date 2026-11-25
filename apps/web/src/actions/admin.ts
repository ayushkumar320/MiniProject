"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@stc/db";
import {
  classSchema,
  settingsSchema,
  studentSchema,
  subjectSchema,
  teacherSchema,
  teachingAssignmentSchema,
} from "@stc/core";
import { runAction, UserError, type ActionResult } from "@/lib/action";
import { hashPassword } from "@/lib/auth/password";
import { assertRole } from "@/lib/auth/session";
import { parseIsoDay } from "@/lib/format";
import { audit } from "@/services/audit";
import { evaluateProgress } from "@/services/progress.service";

const tempPassword = () => `Stc-${randomBytes(4).toString("hex")}9`;
const idOnly = z.object({ id: z.string().min(1) });

async function assertClassInInstitution(classId: string | undefined, institutionId: string) {
  if (!classId) return;
  const ok = await prisma.class.count({ where: { id: classId, institutionId } });
  if (!ok) throw new UserError("Class not found.");
}

export async function createStudent(input: unknown): Promise<ActionResult<{ id: string; password?: string }>> {
  return runAction(studentSchema, input, async (v) => {
    const admin = await assertRole("ADMIN");
    await assertClassInInstitution(v.classId, admin.institutionId);
    if (v.classId && !v.rollNumber) throw new UserError("Enter a roll number for the selected class.");
    const plain = v.password ?? tempPassword();
    const user = await prisma.user.create({
      data: {
        institutionId: admin.institutionId,
        email: v.email,
        name: v.name,
        role: "STUDENT",
        passwordHash: await hashPassword(plain),
        studentProfile: {
          create: {
            studentCode: v.studentCode,
            classId: v.classId ?? null,
            rollNumber: v.rollNumber ?? null,
            dateOfBirth: v.dateOfBirth ? parseIsoDay(v.dateOfBirth) : null,
            phone: v.phone ?? null,
          },
        },
      },
    });
    await audit(admin.id, "user.create", "User", user.id, undefined, { role: "STUDENT", email: v.email });
    revalidatePath("/admin", "layout");
    return { id: user.id, password: v.password ? undefined : plain };
  });
}

export async function updateStudent(userId: string, input: unknown): Promise<ActionResult> {
  return runAction(studentSchema, input, async (v) => {
    const admin = await assertRole("ADMIN");
    await assertClassInInstitution(v.classId, admin.institutionId);
    if (v.classId && !v.rollNumber) throw new UserError("Enter a roll number for the selected class.");
    const before = await prisma.user.findFirstOrThrow({
      where: { id: userId, institutionId: admin.institutionId, role: "STUDENT" },
      include: { studentProfile: true },
    });
    await prisma.user.update({
      where: { id: userId },
      data: {
        email: v.email,
        name: v.name,
        // Role is never accepted from input.
        studentProfile: {
          update: {
            studentCode: v.studentCode,
            classId: v.classId ?? null,
            rollNumber: v.rollNumber ?? null,
            dateOfBirth: v.dateOfBirth ? parseIsoDay(v.dateOfBirth) : null,
            phone: v.phone ?? null,
          },
        },
      },
    });
    await audit(admin.id, "user.update", "User", userId,
      { email: before.email, classId: before.studentProfile?.classId ?? null },
      { email: v.email, classId: v.classId ?? null });
    revalidatePath("/admin", "layout");
  });
}

export async function createTeacher(input: unknown): Promise<ActionResult<{ id: string; password?: string }>> {
  return runAction(teacherSchema, input, async (v) => {
    const admin = await assertRole("ADMIN");
    const plain = v.password ?? tempPassword();
    const user = await prisma.user.create({
      data: {
        institutionId: admin.institutionId,
        email: v.email,
        name: v.name,
        role: "TEACHER",
        passwordHash: await hashPassword(plain),
        teacherProfile: {
          create: {
            employeeCode: v.employeeCode,
            department: v.department,
            designation: v.designation,
            phone: v.phone ?? null,
          },
        },
      },
    });
    await audit(admin.id, "user.create", "User", user.id, undefined, { role: "TEACHER", email: v.email });
    revalidatePath("/admin", "layout");
    return { id: user.id, password: v.password ? undefined : plain };
  });
}

export async function updateTeacher(userId: string, input: unknown): Promise<ActionResult> {
  return runAction(teacherSchema, input, async (v) => {
    const admin = await assertRole("ADMIN");
    await prisma.user.findFirstOrThrow({ where: { id: userId, institutionId: admin.institutionId, role: "TEACHER" } });
    await prisma.user.update({
      where: { id: userId },
      data: {
        email: v.email,
        name: v.name,
        teacherProfile: {
          update: { employeeCode: v.employeeCode, department: v.department, designation: v.designation, phone: v.phone ?? null },
        },
      },
    });
    await audit(admin.id, "user.update", "User", userId, undefined, { email: v.email });
    revalidatePath("/admin", "layout");
  });
}

export async function setUserActive(userId: string, isActive: boolean): Promise<ActionResult> {
  return runAction(idOnly, { id: userId }, async () => {
    const admin = await assertRole("ADMIN");
    if (userId === admin.id) throw new UserError("You can't deactivate your own account.");
    await prisma.user.update({ where: { id: userId, institutionId: admin.institutionId }, data: { isActive } });
    await audit(admin.id, isActive ? "user.activate" : "user.deactivate", "User", userId);
    revalidatePath("/admin", "layout");
  });
}

export async function resetPassword(userId: string): Promise<ActionResult<{ password: string }>> {
  return runAction(idOnly, { id: userId }, async () => {
    const admin = await assertRole("ADMIN");
    const plain = tempPassword();
    await prisma.user.update({
      where: { id: userId, institutionId: admin.institutionId },
      data: { passwordHash: await hashPassword(plain) },
    });
    await audit(admin.id, "user.password_reset", "User", userId);
    return { password: plain };
  });
}

export async function createClass(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(classSchema, input, async (v) => {
    const admin = await assertRole("ADMIN");
    const c = await prisma.class.create({ data: { ...v, institutionId: admin.institutionId } });
    await audit(admin.id, "class.create", "Class", c.id, undefined, v);
    revalidatePath("/admin", "layout");
    return { id: c.id };
  });
}

export async function updateClass(id: string, input: unknown): Promise<ActionResult> {
  return runAction(classSchema, input, async (v) => {
    const admin = await assertRole("ADMIN");
    await prisma.class.update({ where: { id, institutionId: admin.institutionId }, data: v });
    await audit(admin.id, "class.update", "Class", id, undefined, v);
    revalidatePath("/admin", "layout");
  });
}

export async function deleteClass(id: string): Promise<ActionResult> {
  return runAction(idOnly, { id }, async () => {
    const admin = await assertRole("ADMIN");
    const used = await prisma.class.findFirst({
      where: { id, institutionId: admin.institutionId },
      select: { _count: { select: { students: true, attendanceSessions: true, assessments: true } } },
    });
    if (!used) throw new UserError("Class not found.");
    if (used._count.students || used._count.attendanceSessions || used._count.assessments)
      throw new UserError("This class has students or academic records. Move students out first; classes with records can't be deleted.");
    await prisma.class.delete({ where: { id } });
    await audit(admin.id, "class.delete", "Class", id);
    revalidatePath("/admin", "layout");
  });
}

export async function createSubject(input: unknown): Promise<ActionResult> {
  return runAction(subjectSchema, input, async (v) => {
    const admin = await assertRole("ADMIN");
    const s = await prisma.subject.create({ data: { ...v, institutionId: admin.institutionId } });
    await audit(admin.id, "subject.create", "Subject", s.id, undefined, v);
    revalidatePath("/admin", "layout");
  });
}

export async function updateSubject(id: string, input: unknown): Promise<ActionResult> {
  return runAction(subjectSchema, input, async (v) => {
    const admin = await assertRole("ADMIN");
    await prisma.subject.update({ where: { id, institutionId: admin.institutionId }, data: v });
    await audit(admin.id, "subject.update", "Subject", id, undefined, v);
    revalidatePath("/admin", "layout");
  });
}

export async function deleteSubject(id: string): Promise<ActionResult> {
  return runAction(idOnly, { id }, async () => {
    const admin = await assertRole("ADMIN");
    const s = await prisma.subject.findFirst({
      where: { id, institutionId: admin.institutionId },
      select: { _count: { select: { attendanceSessions: true, assessments: true, assignments: true } } },
    });
    if (!s) throw new UserError("Subject not found.");
    if (s._count.attendanceSessions || s._count.assessments || s._count.assignments)
      throw new UserError("This subject has academic records and can't be deleted.");
    await prisma.subject.delete({ where: { id } });
    await audit(admin.id, "subject.delete", "Subject", id);
    revalidatePath("/admin", "layout");
  });
}

export async function assignTeacher(input: unknown): Promise<ActionResult> {
  return runAction(teachingAssignmentSchema, input, async (v) => {
    const admin = await assertRole("ADMIN");
    const [c, s, t] = await Promise.all([
      prisma.class.count({ where: { id: v.classId, institutionId: admin.institutionId } }),
      prisma.subject.count({ where: { id: v.subjectId, institutionId: admin.institutionId } }),
      prisma.teacherProfile.count({ where: { id: v.teacherId, user: { institutionId: admin.institutionId, isActive: true } } }),
    ]);
    if (!c || !s || !t) throw new UserError("Choose a valid class, subject and active teacher.");
    // One teacher per class+subject: reassign if it already exists.
    const ta = await prisma.teachingAssignment.upsert({
      where: { classId_subjectId: { classId: v.classId, subjectId: v.subjectId } },
      create: v,
      update: { teacherId: v.teacherId },
    });
    await audit(admin.id, "teaching.assign", "TeachingAssignment", ta.id, undefined, v);
    revalidatePath("/admin", "layout");
  });
}

export async function removeTeachingAssignment(id: string): Promise<ActionResult> {
  return runAction(idOnly, { id }, async () => {
    const admin = await assertRole("ADMIN");
    await prisma.teachingAssignment.delete({ where: { id, class: { institutionId: admin.institutionId } } });
    await audit(admin.id, "teaching.remove", "TeachingAssignment", id);
    revalidatePath("/admin", "layout");
  });
}

export async function updateSettings(input: unknown): Promise<ActionResult> {
  return runAction(settingsSchema, input, async (v) => {
    const admin = await assertRole("ADMIN");
    const before = await prisma.institution.findUniqueOrThrow({
      where: { id: admin.institutionId },
      include: { warningRules: true },
    });
    await prisma.$transaction([
      prisma.institution.update({
        where: { id: admin.institutionId },
        data: { name: v.name, lowAttendanceThreshold: v.lowAttendanceThreshold, lateCountsAsPresent: v.lateCountsAsPresent },
      }),
      ...v.rules.map((r) =>
        prisma.warningRule.update({
          where: { id: r.id, institutionId: admin.institutionId },
          data: { threshold: r.threshold, isEnabled: r.isEnabled },
        }),
      ),
    ]);
    await audit(admin.id, "settings.update", "Institution", admin.institutionId,
      { name: before.name, lowAttendanceThreshold: before.lowAttendanceThreshold, lateCountsAsPresent: before.lateCountsAsPresent,
        rules: before.warningRules.map((r) => ({ kind: r.kind, threshold: Number(r.threshold), isEnabled: r.isEnabled })) },
      v);
    revalidatePath("/", "layout");
  });
}

export async function runInstitutionEvaluation(): Promise<ActionResult<{ evaluated: number; created: number }>> {
  return runAction(z.object({}), {}, async () => {
    const admin = await assertRole("ADMIN");
    const r = await evaluateProgress(admin.institutionId);
    revalidatePath("/", "layout");
    return r;
  });
}

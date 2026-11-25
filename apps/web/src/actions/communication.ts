"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@stc/db";
import { announcementSchema, messageSchema, startConversationSchema } from "@stc/core";
import { runAction, UserError, type ActionResult } from "@/lib/action";
import { assertRole, AuthError } from "@/lib/auth/session";
import { assertTeachingAssignment } from "@/services/access";
import { notify, studentUserIdsInClass } from "@/services/audit";

export async function createAnnouncement(input: unknown): Promise<ActionResult> {
  return runAction(announcementSchema, input, async (v) => {
    const me = await assertRole("TEACHER", "ADMIN");
    let classId: string | null = null;
    let subjectId: string | null = null;
    let recipients: string[];
    if (me.role === "TEACHER") {
      if (!v.teachingAssignmentId) throw new UserError("Choose a class.");
      const ta = await assertTeachingAssignment(me.teacherProfile!.id, v.teachingAssignmentId);
      classId = ta.classId;
      subjectId = ta.subjectId;
      recipients = await studentUserIdsInClass(ta.classId);
    } else {
      recipients = (
        await prisma.user.findMany({ where: { institutionId: me.institutionId, isActive: true, role: { not: "ADMIN" } }, select: { id: true } })
      ).map((u) => u.id);
    }
    await prisma.announcement.create({ data: { authorId: me.id, classId, subjectId, title: v.title, body: v.body } });
    await notify(recipients, "New announcement", v.title, me.role === "TEACHER" ? "/student/announcements" : undefined);
    revalidatePath("/", "layout");
  });
}

export async function deleteAnnouncement(id: string): Promise<ActionResult> {
  return runAction(z.object({ id: z.string().min(1) }), { id }, async () => {
    const me = await assertRole("TEACHER", "ADMIN");
    const a = await prisma.announcement.findUnique({ where: { id } });
    if (!a || (a.authorId !== me.id && me.role !== "ADMIN")) throw new AuthError("You can only delete your own announcements.");
    await prisma.announcement.delete({ where: { id } });
    revalidatePath("/", "layout");
  });
}

/** Teacher ↔ student pairs are allowed only when the teacher teaches the student's class. */
async function canTalk(teacherUserId: string, studentUserId: string) {
  return (
    (await prisma.studentProfile.count({
      where: {
        userId: studentUserId,
        user: { isActive: true },
        class: { teachingAssignments: { some: { teacher: { userId: teacherUserId } } } },
      },
    })) > 0
  );
}

export async function startConversation(input: unknown): Promise<ActionResult> {
  const result = await runAction(startConversationSchema, input, async (v) => {
    const me = await assertRole("TEACHER", "STUDENT");
    const [teacherId, studentId] = me.role === "TEACHER" ? [me.id, v.otherUserId] : [v.otherUserId, me.id];
    if (!(await canTalk(teacherId, studentId))) throw new AuthError("You can only message your own teachers or students.");
    const convo = await prisma.conversation.upsert({
      where: { teacherId_studentId: { teacherId, studentId } },
      create: { teacherId, studentId },
      update: {},
    });
    await prisma.message.create({ data: { conversationId: convo.id, senderId: me.id, body: v.body } });
    await prisma.conversation.update({ where: { id: convo.id }, data: { updatedAt: new Date() } });
    await notify([v.otherUserId], `Message from ${me.name}`, v.body.slice(0, 120),
      `/${me.role === "TEACHER" ? "student" : "teacher"}/messages/${convo.id}`);
    return `/${me.role.toLowerCase()}/messages/${convo.id}`;
  });
  if (!result.ok) return result;
  redirect(result.data!);
}

export async function sendMessage(input: unknown): Promise<ActionResult> {
  return runAction(messageSchema, input, async (v) => {
    const me = await assertRole("TEACHER", "STUDENT");
    const c = await prisma.conversation.findUnique({ where: { id: v.conversationId } });
    if (!c || (c.teacherId !== me.id && c.studentId !== me.id)) throw new AuthError("Conversation not found.");
    if (!(await canTalk(c.teacherId, c.studentId))) throw new AuthError("This conversation is closed.");
    await prisma.message.create({ data: { conversationId: c.id, senderId: me.id, body: v.body } });
    await prisma.conversation.update({ where: { id: c.id }, data: { updatedAt: new Date() } });
    const other = c.teacherId === me.id ? c.studentId : c.teacherId;
    await notify([other], `Message from ${me.name}`, v.body.slice(0, 120),
      `/${me.role === "TEACHER" ? "student" : "teacher"}/messages/${c.id}`);
    revalidatePath(`/${me.role.toLowerCase()}/messages`, "layout");
  });
}

export async function markNotificationsRead(): Promise<ActionResult> {
  return runAction(z.object({}), {}, async () => {
    const me = await assertRole("ADMIN", "TEACHER", "STUDENT");
    await prisma.notification.updateMany({ where: { userId: me.id, readAt: null }, data: { readAt: new Date() } });
    revalidatePath("/", "layout");
  });
}

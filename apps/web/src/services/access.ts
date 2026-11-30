import "server-only";
// Authorization queries. Teacher scope = TeachingAssignment rows; student scope = own profile.
import { prisma } from "@stc/db";
import { AuthError, assertRole } from "@/lib/auth/session";

export function teachingAssignmentsFor(teacherId: string) {
  return prisma.teachingAssignment.findMany({
    where: { teacherId },
    include: { class: true, subject: true },
    orderBy: [{ class: { name: "asc" } }, { class: { section: "asc" } }, { subject: { name: "asc" } }],
  });
}

/** Throws unless the teacher owns this teaching assignment. */
export async function assertTeachingAssignment(teacherId: string, teachingAssignmentId: string) {
  const ta = await prisma.teachingAssignment.findUnique({
    where: { id: teachingAssignmentId },
    include: { class: true, subject: true },
  });
  if (!ta || ta.teacherId !== teacherId) throw new AuthError("You don't teach that class and subject.");
  return ta;
}

export async function assertTeaches(teacherId: string, classId: string, subjectId: string) {
  const ta = await prisma.teachingAssignment.findUnique({
    where: { classId_subjectId: { classId, subjectId } },
    include: { class: true, subject: true },
  });
  if (!ta || ta.teacherId !== teacherId) throw new AuthError("You don't teach that class and subject.");
  return ta;
}

/** Student profile ids in any class this teacher teaches. */
export async function teacherStudentIds(teacherId: string) {
  const rows = await prisma.studentProfile.findMany({
    where: { class: { teachingAssignments: { some: { teacherId } } }, user: { isActive: true } },
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

export async function assertTeacherCanSeeStudent(teacherId: string, studentId: string) {
  const ok = await prisma.studentProfile.count({
    where: { id: studentId, class: { teachingAssignments: { some: { teacherId } } } },
  });
  if (!ok) throw new AuthError("That student is not in your classes.");
}

/** Teachers act on students in their classes; admins on any student in their institution. */
export async function staffForStudent(studentId: string) {
  const me = await assertRole("TEACHER", "ADMIN");
  if (me.role === "TEACHER") await assertTeacherCanSeeStudent(me.teacherProfile!.id, studentId);
  else {
    const ok = await prisma.studentProfile.count({ where: { id: studentId, user: { institutionId: me.institutionId } } });
    if (!ok) throw new AuthError("Student not found.");
  }
  return me;
}

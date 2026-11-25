import "server-only";
import { prisma } from "@stc/db";

/** Assignments for the student's class with this student's own submission only. */
export function studentAssignments(studentId: string, classId: string | null) {
  if (!classId) return Promise.resolve([]);
  return prisma.assignment.findMany({
    where: { classId },
    include: { subject: true, submissions: { where: { studentId } } },
    orderBy: { dueAt: "desc" },
  });
}

export function submissionStatus(a: { dueAt: Date; submissions: { status: string }[] }) {
  const s = a.submissions[0];
  if (s) return s.status;
  return "NOT_SUBMITTED";
}

export function studentAnnouncements(classId: string | null, institutionId: string, take = 50) {
  return prisma.announcement.findMany({
    where: { OR: [{ classId: null, author: { institutionId } }, ...(classId ? [{ classId }] : [])] },
    include: { author: { select: { name: true } }, class: true, subject: true },
    orderBy: { createdAt: "desc" },
    take,
  });
}

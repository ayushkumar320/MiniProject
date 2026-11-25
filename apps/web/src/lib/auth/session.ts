import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@stc/db";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  signSession,
  verifySession,
  type Role,
  type SessionPayload,
} from "./session-token";

export async function createSession(payload: SessionPayload) {
  (await cookies()).set(SESSION_COOKIE, await signSession(payload), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function deleteSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/**
 * The signed-in user, re-read from the DB on every request so deactivation
 * and role changes take effect immediately. Memoized per request.
 */
export const getCurrentUser = cache(async () => {
  const session = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      institutionId: true,
      studentProfile: { select: { id: true, classId: true } },
      teacherProfile: { select: { id: true } },
    },
  });
  if (!user || !user.isActive || user.role !== session.role) return null;
  return user;
});

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

export class AuthError extends Error {}

/** For pages: redirect to login when not allowed. */
export async function requireRole<R extends Role>(role: R) {
  const user = await getCurrentUser();
  // Cookie may still verify while the account is deactivated: clear it, or proxy would bounce /login back here.
  if (!user) redirect("/auth/signout");
  if (user.role !== role) redirect("/auth/signout");
  return user as CurrentUser & { role: R };
}

/** For actions/route handlers: throw instead of redirect. */
export async function assertRole(...roles: Role[]) {
  const user = await getCurrentUser();
  if (!user || !roles.includes(user.role)) throw new AuthError("You are not allowed to do that.");
  return user;
}

export async function requireTeacher() {
  const user = await requireRole("TEACHER");
  return { ...user, teacherId: user.teacherProfile!.id };
}

export async function requireStudent() {
  const user = await requireRole("STUDENT");
  return { ...user, studentId: user.studentProfile!.id, classId: user.studentProfile!.classId };
}

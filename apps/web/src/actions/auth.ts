"use server";
import { redirect } from "next/navigation";
import { prisma } from "@stc/db";
import { changePasswordSchema, loginSchema } from "@stc/core";
import { runAction, UserError, type ActionResult } from "@/lib/action";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSession, deleteSession, getCurrentUser, AuthError } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/session-token";
import { audit } from "@/services/audit";

// Hash compared for unknown emails so they take as long as a wrong password.
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hashPassword("not-a-real-password-0"));

export async function login(input: unknown, next?: string): Promise<ActionResult> {
  const result = await runAction(loginSchema, input, async ({ email, password }) => {
    const user = await prisma.user.findUnique({ where: { email } });
    const ok = await verifyPassword(password, user?.passwordHash ?? (await getDummyHash()));
    if (!user || !ok) throw new UserError("Email or password is incorrect.");
    if (!user.isActive) throw new UserError("This account has been deactivated. Contact your administrator.");
    await createSession({ userId: user.id, role: user.role });
    return roleHome[user.role];
  });
  if (!result.ok) return result;
  const home = result.data!;
  // Only follow same-area relative paths.
  redirect(next && next.startsWith(`${home}/`) ? next : home);
}

export async function logout() {
  await deleteSession();
  redirect("/login");
}

export async function changePassword(input: unknown): Promise<ActionResult> {
  return runAction(changePasswordSchema, input, async ({ currentPassword, newPassword }) => {
    const me = await getCurrentUser();
    if (!me) throw new AuthError("Please sign in again.");
    const user = await prisma.user.findUniqueOrThrow({ where: { id: me.id } });
    if (!(await verifyPassword(currentPassword, user.passwordHash)))
      throw new UserError("Current password is incorrect.");
    await prisma.user.update({ where: { id: me.id }, data: { passwordHash: await hashPassword(newPassword) } });
    await audit(me.id, "user.password_change", "User", me.id);
  });
}

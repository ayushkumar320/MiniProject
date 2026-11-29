import "server-only";
import { z } from "zod";
import { Prisma, clearQueryCache } from "@stc/db";
import { AuthError } from "@/lib/auth/session";

export type ActionResult<T = void> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

/** Expected, user-facing failure (e.g. "attendance already taken"). */
export class UserError extends Error {}

/** Validate input with Zod, run fn, and convert known errors into safe messages. */
export async function runAction<S extends z.ZodType, T>(
  schema: S,
  input: unknown,
  fn: (data: z.output<S>) => Promise<T>,
): Promise<ActionResult<T>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix the highlighted fields.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
    };
  }
  try {
    return { ok: true, data: await fn(parsed.data) };
  } catch (e) {
    return toActionError(e);
  } finally {
    clearQueryCache(); // also covers transactions committing after a concurrent read
  }
}

export function toActionError(e: unknown): { ok: false; error: string } {
  if (e instanceof AuthError || e instanceof UserError) return { ok: false, error: e.message };
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
    return { ok: false, error: duplicateMessage(e.meta) };
  }
  // Re-throw Next.js control-flow errors (redirect/notFound).
  if (e && typeof e === "object" && "digest" in e) throw e;
  console.error(e);
  return { ok: false, error: "Something went wrong. Please try again." };
}

const friendly: Record<string, string> = {
  email: "An account with this email already exists.",
  studentCode: "This Student ID is already in use.",
  employeeCode: "This Teacher ID is already in use.",
  rollNumber: "This roll number is already taken in the selected class.",
  code: "A subject with this code already exists.",
  section: "This class and section already exist for that academic year.",
  date: "Attendance for this class, subject and date already exists.",
};

/** Driver adapters report the violated index name (e.g. "StudentProfile_classId_rollNumber_key"); older engines report fields. */
function duplicateMessage(meta: Record<string, unknown> | undefined) {
  const cause = (meta?.driverAdapterError as { cause?: { constraint?: { index?: string; fields?: string[] } } } | undefined)?.cause;
  const haystack = [JSON.stringify(meta?.target ?? ""), cause?.constraint?.index ?? "", ...(cause?.constraint?.fields ?? [])].join(" ");
  const hit = Object.keys(friendly).find((k) => haystack.includes(k));
  return hit ? friendly[hit]! : "That value is already in use.";
}

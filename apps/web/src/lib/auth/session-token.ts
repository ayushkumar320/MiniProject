// Edge-safe session token helpers (used by proxy.ts and the server session layer).
import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "stc_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 8; // one school day
export type Role = "ADMIN" | "TEACHER" | "STUDENT";
export type SessionPayload = { userId: string; role: Role };

function key() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must be set (32+ chars)");
  return new TextEncoder().encode(secret);
}

export async function signSession(payload: SessionPayload) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(key());
}

export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    if (typeof payload.userId !== "string") return null;
    if (payload.role !== "ADMIN" && payload.role !== "TEACHER" && payload.role !== "STUDENT") return null;
    return { userId: payload.userId, role: payload.role };
  } catch {
    return null;
  }
}

export const roleHome: Record<Role, string> = {
  ADMIN: "/admin",
  TEACHER: "/teacher",
  STUDENT: "/student",
};

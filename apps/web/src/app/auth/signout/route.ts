import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/session-token";

/** Clears a session that is no longer valid (e.g. account deactivated) and returns to login. */
export function GET(req: NextRequest) {
  const res = NextResponse.redirect(new URL("/login?error=ended", req.url));
  res.cookies.delete(SESSION_COOKIE);
  return res;
}

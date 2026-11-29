// Optimistic route protection only. Real authorization happens in pages,
// server actions and services, which re-check the user against the database.
import { NextResponse, type NextRequest } from "next/server";
import { roleHome, SESSION_COOKIE, verifySession } from "@/lib/auth/session-token";

const areas = { "/admin": "ADMIN", "/teacher": "TEACHER", "/student": "STUDENT" } as const;

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === "/login" || pathname === "/signup") {
    return session ? NextResponse.redirect(new URL(roleHome[session.role], req.url)) : NextResponse.next();
  }

  const area = (Object.keys(areas) as (keyof typeof areas)[]).find(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
  if (!area) return NextResponse.next();
  if (!session) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  if (areas[area] !== session.role) return NextResponse.redirect(new URL(roleHome[session.role], req.url));
  return NextResponse.next();
}

export const config = { matcher: ["/login", "/signup", "/admin/:path*", "/teacher/:path*", "/student/:path*"] };

import type { Metadata } from "next";
import Link from "next/link";
import { BellRing } from "lucide-react";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : undefined;
  const ended = sp.error === "ended";
  return (
    <main className="flex min-h-dvh flex-col bg-[radial-gradient(ellipse_at_top,var(--accent),transparent_60%)] px-4 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto w-full max-w-sm">
        <Link href="/" className="mb-8 flex items-center gap-2 font-semibold">
          <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground">
            <BellRing className="size-4" aria-hidden="true" />
          </span>
          Student–Teacher Connect
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="mt-1 mb-6 text-sm text-muted-foreground">Welcome back. Sign in with your email and password.</p>
        {ended && (
          <p role="alert" className="mb-4 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
            Your session has ended. Please sign in again.
          </p>
        )}
        <LoginForm next={next} />
        <p className="mt-6 text-sm text-muted-foreground">
          New here?{" "}
          <Link href="/signup" className="font-medium text-foreground underline underline-offset-4">Create an account</Link>
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          Forgot your password? Ask your administrator to reset it.
        </p>
      </div>
    </main>
  );
}

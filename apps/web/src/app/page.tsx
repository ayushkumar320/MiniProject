import Link from "next/link";
import {
  BellRing,
  BookOpenCheck,
  CalendarCheck,
  ChartLine,
  ClipboardList,
  GraduationCap,
  HeartHandshake,
  MessagesSquare,
  ShieldCheck,
  Users,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const modules = [
  { icon: CalendarCheck, title: "Attendance", body: "Mark a class in under a minute, with an audit trail for every change." },
  { icon: BookOpenCheck, title: "Assessments & marks", body: "Draft, validate and publish results with class averages built in." },
  { icon: ClipboardList, title: "Assignments", body: "Share work, collect files securely and return feedback." },
  { icon: MessagesSquare, title: "Messages & notices", body: "Class announcements and simple teacher–student threads." },
  { icon: HeartHandshake, title: "Early support", body: "Transparent warning rules help teachers notice who needs a check-in." },
  { icon: ChartLine, title: "Reports", body: "Attendance and performance summaries with CSV export." },
];

const roles = [
  { icon: ShieldCheck, title: "Administrators", body: "Set up classes, subjects, staff and students for the institution." },
  { icon: Users, title: "Teachers", body: "Run day-to-day classroom work for the classes they are assigned." },
  { icon: GraduationCap, title: "Students", body: "See their own attendance, marks, assignments and feedback." },
];

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-10 border-b bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <span className="grid size-8 place-items-center rounded-xl bg-primary text-primary-foreground">
              <BellRing className="size-4" aria-hidden="true" />
            </span>
            <span className="sm:hidden">STConnect</span><span className="hidden sm:inline">Student–Teacher Connect</span>
          </Link>
          <div className="flex gap-2">
            <Link href="/login" className={buttonVariants({ variant: "ghost", size: "lg" })}>
              Sign in
            </Link>
            <Link href="/signup" className={buttonVariants({ size: "lg" })}>
              Sign up
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 pt-12 pb-10 sm:px-6 sm:pt-20 sm:pb-16">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
            <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
            One calm place for classroom records
          </p>
          <h1 className="max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl">
            Know how every student is doing — before it becomes a problem.
          </h1>
          <p className="mt-5 max-w-2xl text-base text-muted-foreground sm:text-lg">
            Attendance, marks, assignments and messages live together, so teachers spend less time on
            registers and more time with the students who need them.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/signup" className={cn(buttonVariants({ size: "lg" }), "h-11 px-5 text-base")}>
              Create an account
            </Link>
            <Link href="/login" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 px-5 text-base")}>
              Sign in
            </Link>
            <a href="#modules" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 px-5 text-base")}>
              See what’s inside
            </a>
          </div>
        </section>

        <section aria-labelledby="roles-heading" className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
          <h2 id="roles-heading" className="sr-only">Who it’s for</h2>
          <ul className="grid gap-3 sm:grid-cols-3">
            {roles.map(({ icon: Icon, title, body }) => (
              <li key={title} className="rounded-2xl border bg-card p-5 shadow-xs">
                <Icon className="mb-3 size-5 text-primary" aria-hidden="true" />
                <h3 className="font-medium">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="modules" aria-labelledby="modules-heading" className="border-t bg-secondary/40">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
            <h2 id="modules-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Everything a classroom runs on
            </h2>
            <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {modules.map(({ icon: Icon, title, body }) => (
                <li key={title} className="flex gap-4 rounded-2xl border bg-card p-5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-medium">{title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="border-t pb-[env(safe-area-inset-bottom)]">
        <p className="mx-auto max-w-6xl px-4 py-6 text-sm text-muted-foreground sm:px-6">
          Student–Teacher Connect · Software Engineering &amp; Project Management mini project
        </p>
      </footer>
    </div>
  );
}

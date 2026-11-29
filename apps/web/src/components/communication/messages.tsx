import Link from "next/link";
import { ChevronLeft, MessagesSquare } from "lucide-react";
import { prisma } from "@stc/db";
import { format, formatDistanceToNow } from "date-fns";
import { EmptyState } from "@/components/shared/empty-state";
import { fmtDay, initials } from "@/lib/format";
import { cn } from "@/lib/utils";
import { publish } from "@/lib/realtime";
import { ReplyForm } from "./forms";

export async function ConversationList({ userId, basePath }: { userId: string; basePath: string }) {
  const convos = await prisma.conversation.findMany({
    where: { OR: [{ teacherId: userId }, { studentId: userId }] },
    include: {
      teacher: { select: { id: true, name: true } },
      student: { select: { id: true, name: true } },
      messages: { orderBy: { createdAt: "desc" }, take: 1 },
      _count: { select: { messages: { where: { readAt: null, senderId: { not: userId } } } } },
    },
    orderBy: { updatedAt: "desc" },
  });
  if (convos.length === 0) return <EmptyState icon={MessagesSquare} title="No conversations yet" description="Start one with the form alongside." />;
  return (
    <section className="overflow-hidden rounded-2xl border bg-card shadow-xs" aria-labelledby="inbox-h">
    <h2 id="inbox-h" className="border-b px-4 py-3 font-semibold">Conversations <span className="text-sm font-normal text-muted-foreground">· {convos.length}</span></h2>
    <ul className="divide-y">
      {convos.map((c) => {
        const other = c.teacher.id === userId ? c.student : c.teacher;
        const last = c.messages[0];
        const unread = c._count.messages;
        return (
          <li key={c.id}>
            <Link href={`${basePath}/${c.id}`} className={cn("flex items-center gap-3 px-4 py-3 hover:bg-accent/40", unread > 0 && "bg-accent/25")}>
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">{initials(other.name)}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className={cn("truncate text-sm", unread ? "font-semibold" : "font-medium")}>{other.name}</span>
                  {last && <span className="shrink-0 text-xs text-muted-foreground">{formatDistanceToNow(last.createdAt, { addSuffix: true })}</span>}
                </span>
                <span className="flex items-center gap-2">
                  <span className="truncate text-sm text-muted-foreground">{last ? `${last.senderId === userId ? "You: " : ""}${last.body}` : "No messages"}</span>
                  {unread > 0 && <span className="ml-auto grid min-w-5 place-items-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">{unread}<span className="sr-only"> unread</span></span>}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
    </section>
  );
}

/** Renders a thread the user participates in and marks incoming messages read. Returns null if not a participant. */
export async function Thread({ userId, conversationId, backHref }: { userId: string; conversationId: string; backHref: string }) {
  const c = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      teacher: { select: { id: true, name: true, teacherProfile: { select: { designation: true, department: true } } } },
      student: { select: { id: true, name: true, studentProfile: { select: { rollNumber: true, class: { select: { name: true, section: true } } } } } },
      messages: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!c || (c.teacherId !== userId && c.studentId !== userId)) return null;
  const iAmTeacher = c.teacherId === userId;
  const other = iAmTeacher ? c.student : c.teacher;
  const sp = c.student.studentProfile;
  const tp = c.teacher.teacherProfile;
  const subtitle = iAmTeacher
    ? ["Student", sp?.class && `${sp.class.name} ${sp.class.section}`, sp?.rollNumber && `Roll ${sp.rollNumber}`].filter(Boolean).join(" · ")
    : ["Teacher", tp?.designation, tp?.department].filter(Boolean).join(" · ");
  const { count } = await prisma.message.updateMany({ where: { conversationId, senderId: { not: userId }, readAt: null }, data: { readAt: new Date() } });
  if (count > 0) publish([other.id], { type: "refresh" }); // live "Read" receipt for the sender
  const dayKey = (d: Date) => fmtDay(d, "EEEE, d MMM");
  return (
    <div className="flex h-[calc(100dvh-11rem)] min-h-[26rem] flex-col overflow-hidden rounded-2xl border bg-card shadow-xs md:h-[calc(100dvh-8.5rem)]">
      <div className="flex items-center gap-3 border-b px-3 py-3 sm:px-4">
        <Link href={backHref} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Back to messages">
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Link>
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-foreground" aria-hidden="true">{initials(other.name)}</span>
        <div className="min-w-0">
          <h1 className="truncate font-semibold">{other.name}</h1>
          <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
        </div>
      </div>
      {/* column-reverse keeps the scroll pinned to the newest message as live updates arrive */}
      <div className="flex flex-1 flex-col-reverse overflow-y-auto bg-muted/30">
        {c.messages.length === 0 ? (
          <p className="m-auto p-6 text-center text-sm text-muted-foreground">No messages yet. Say hello 👋</p>
        ) : (
          <ol className="flex flex-col gap-2 p-4" aria-label="Messages">
            {c.messages.map((m, i) => {
              const mine = m.senderId === userId;
              const newDay = i === 0 || dayKey(c.messages[i - 1]!.createdAt) !== dayKey(m.createdAt);
              const grouped = !newDay && c.messages[i - 1]!.senderId === m.senderId;
              return (
                <li key={m.id} className="contents">
                  {newDay && (
                    <span className="my-2 self-center rounded-full bg-card px-3 py-1 text-xs font-medium text-muted-foreground shadow-xs">{dayKey(m.createdAt)}</span>
                  )}
                  <div className={cn("flex max-w-[80%] flex-col", mine ? "self-end items-end" : "self-start items-start", grouped ? "-mt-1" : "mt-1")}>
                    <p className={cn("rounded-2xl px-3.5 py-2 text-sm whitespace-pre-line shadow-xs", mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-card")}>
                      <span className="sr-only">{mine ? "You" : other.name}: </span>{m.body}
                    </p>
                    <span className="mt-1 px-1 text-[0.7rem] text-muted-foreground">
                      {format(m.createdAt, "h:mm a")}{mine && (m.readAt ? " · Read" : " · Sent")}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
      <div className="border-t bg-card p-3"><ReplyForm conversationId={c.id} /></div>
    </div>
  );
}

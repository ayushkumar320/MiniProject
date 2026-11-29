import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import { prisma } from "@stc/db";
import { formatDistanceToNow } from "date-fns";
import { EmptyState } from "@/components/shared/empty-state";
import { fmtDateTime, initials } from "@/lib/format";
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
  if (convos.length === 0) return <EmptyState icon={MessagesSquare} title="No conversations yet" description="Start one below." />;
  return (
    <ul className="divide-y rounded-2xl border bg-card">
      {convos.map((c) => {
        const other = c.teacher.id === userId ? c.student : c.teacher;
        const last = c.messages[0];
        const unread = c._count.messages;
        return (
          <li key={c.id}>
            <Link href={`${basePath}/${c.id}`} className="flex items-center gap-3 p-3 hover:bg-accent/40">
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
  );
}

/** Renders a thread the user participates in and marks incoming messages read. Returns null if not a participant. */
export async function Thread({ userId, conversationId }: { userId: string; conversationId: string }) {
  const c = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: { teacher: { select: { id: true, name: true } }, student: { select: { id: true, name: true } }, messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!c || (c.teacherId !== userId && c.studentId !== userId)) return null;
  const other = c.teacherId === userId ? c.student : c.teacher;
  const { count } = await prisma.message.updateMany({ where: { conversationId, senderId: { not: userId }, readAt: null }, data: { readAt: new Date() } });
  if (count > 0) publish([other.id], { type: "refresh" }); // live "Read" receipt for the sender
  return (
    <div className="flex flex-col rounded-2xl border bg-card">
      <div className="border-b px-4 py-3">
        <p className="font-semibold">{other.name}</p>
      </div>
      {/* column-reverse keeps the scroll pinned to the newest message as live updates arrive */}
      <div className="flex max-h-[60dvh] flex-col-reverse overflow-y-auto">
      <ol className="flex flex-col gap-3 p-4" aria-label="Messages">
        {c.messages.map((m) => {
          const mine = m.senderId === userId;
          return (
            <li key={m.id} className={cn("flex max-w-[85%] flex-col", mine ? "self-end items-end" : "self-start items-start")}>
              <p className={cn("rounded-2xl px-3.5 py-2 text-sm whitespace-pre-line", mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-muted")}>
                <span className="sr-only">{mine ? "You" : other.name}: </span>{m.body}
              </p>
              <span className="mt-1 text-[0.7rem] text-muted-foreground">
                {fmtDateTime(m.createdAt)}{mine && (m.readAt ? " · Read" : " · Sent")}
              </span>
            </li>
          );
        })}
      </ol>
      </div>
      <div className="border-t p-3"><ReplyForm conversationId={c.id} /></div>
    </div>
  );
}

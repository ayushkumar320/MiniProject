import { notFound } from "next/navigation";
import { Thread } from "@/components/communication/messages";
import { requireStudent } from "@/lib/auth/session";

export default async function Page({ params }: PageProps<"/student/messages/[id]">) {
  const me = await requireStudent();
  const { id } = await params;
  const thread = await Thread({ userId: me.id, conversationId: id, backHref: "/student/messages" });
  if (!thread) notFound();
  return thread;
}

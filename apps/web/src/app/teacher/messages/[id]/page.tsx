import { notFound } from "next/navigation";
import { Thread } from "@/components/communication/messages";
import { requireTeacher } from "@/lib/auth/session";

export default async function Page({ params }: PageProps<"/teacher/messages/[id]">) {
  const me = await requireTeacher();
  const { id } = await params;
  const thread = await Thread({ userId: me.id, conversationId: id, backHref: "/teacher/messages" });
  if (!thread) notFound();
  return thread;
}

import { notFound } from "next/navigation";
import { Thread } from "@/components/communication/messages";
import { PageHeader } from "@/components/shared/page-header";
import { requireTeacher } from "@/lib/auth/session";

export default async function Page({ params }: PageProps<"/teacher/messages/[id]">) {
  const me = await requireTeacher();
  const { id } = await params;
  const thread = await Thread({ userId: me.id, conversationId: id });
  if (!thread) notFound();
  return (
    <>
      <PageHeader title="Conversation" back={{ href: "/teacher/messages", label: "Messages" }} />
      {thread}
    </>
  );
}

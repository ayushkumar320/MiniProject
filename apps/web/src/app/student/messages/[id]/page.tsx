import { notFound } from "next/navigation";
import { Thread } from "@/components/communication/messages";
import { PageHeader } from "@/components/shared/page-header";
import { requireStudent } from "@/lib/auth/session";

export default async function Page({ params }: PageProps<"/student/messages/[id]">) {
  const me = await requireStudent();
  const { id } = await params;
  const thread = await Thread({ userId: me.id, conversationId: id });
  if (!thread) notFound();
  return (
    <>
      <PageHeader title="Conversation" back={{ href: "/student/messages", label: "Messages" }} />
      {thread}
    </>
  );
}

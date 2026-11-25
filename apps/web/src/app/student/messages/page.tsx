import { prisma } from "@stc/db";
import { ConversationList } from "@/components/communication/messages";
import { NewConversationForm } from "@/components/communication/forms";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { requireStudent } from "@/lib/auth/session";

export default async function StudentMessages() {
  const me = await requireStudent();
  const tas = me.classId
    ? await prisma.teachingAssignment.findMany({ where: { classId: me.classId, teacher: { user: { isActive: true } } }, include: { teacher: { include: { user: true } }, subject: true } })
    : [];
  const teachers = [...new Map(tas.map((t) => [t.teacher.userId, { value: t.teacher.userId, label: `${t.teacher.user.name} (${tas.filter((x) => x.teacher.userId === t.teacher.userId).map((x) => x.subject.code).join(", ")})` }])).values()];
  return (
    <>
      <PageHeader title="Messages" description="Message the teachers of your class." />
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <ConversationList userId={me.id} basePath="/student/messages" />
        <Section title="New message"><NewConversationForm label="Teacher" people={teachers} /></Section>
      </div>
    </>
  );
}

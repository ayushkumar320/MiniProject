import { prisma } from "@stc/db";
import { ConversationList } from "@/components/communication/messages";
import { NewConversationForm } from "@/components/communication/forms";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { requireTeacher } from "@/lib/auth/session";

export default async function TeacherMessages() {
  const me = await requireTeacher();
  const students = await prisma.studentProfile.findMany({
    where: { user: { isActive: true }, class: { teachingAssignments: { some: { teacherId: me.teacherId } } } },
    include: { user: true, class: true }, orderBy: [{ class: { name: "asc" } }, { rollNumber: "asc" }],
  });
  return (
    <>
      <PageHeader title="Messages" description="Academic messages with students in your classes." />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <ConversationList userId={me.id} basePath="/teacher/messages" />
        <Section className="lg:sticky lg:top-24" title="New message" description="Starts a new thread, or continues an existing one.">
          <NewConversationForm label="Student" people={students.map((s) => ({ value: s.userId, label: `${s.user.name} (${s.class?.name ?? ""} ${s.class?.section ?? ""})` }))} />
        </Section>
      </div>
    </>
  );
}

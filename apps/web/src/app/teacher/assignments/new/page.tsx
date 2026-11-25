import { AssignmentForm } from "@/components/teacher/forms";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { requireTeacher } from "@/lib/auth/session";
import { ACCEPT_ATTR } from "@/lib/storage";
import { teachingAssignmentsFor } from "@/services/access";

export default async function NewAssignment() {
  const me = await requireTeacher();
  const tas = await teachingAssignmentsFor(me.teacherId);
  return (
    <>
      <PageHeader title="New assignment" back={{ href: "/teacher/assignments", label: "Assignments" }} />
      {tas.length === 0 ? <EmptyState title="No classes assigned" /> : (
        <Section>
          <AssignmentForm accept={ACCEPT_ATTR} classes={tas.map((t) => ({ value: t.id, label: `${t.class.name} ${t.class.section} · ${t.subject.code} ${t.subject.name}` }))} />
        </Section>
      )}
    </>
  );
}

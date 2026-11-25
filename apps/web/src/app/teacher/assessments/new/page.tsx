import { AssessmentForm } from "@/components/teacher/forms";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { requireTeacher } from "@/lib/auth/session";
import { todayIso } from "@/lib/format";
import { teachingAssignmentsFor } from "@/services/access";

export default async function NewAssessment() {
  const me = await requireTeacher();
  const tas = await teachingAssignmentsFor(me.teacherId);
  return (
    <>
      <PageHeader title="New assessment" back={{ href: "/teacher/assessments", label: "Assessments" }} />
      {tas.length === 0 ? <EmptyState title="No classes assigned" /> : (
        <Section>
          <AssessmentForm today={todayIso()} classes={tas.map((t) => ({ value: t.id, label: `${t.class.name} ${t.class.section} · ${t.subject.code} ${t.subject.name}` }))} />
        </Section>
      )}
    </>
  );
}

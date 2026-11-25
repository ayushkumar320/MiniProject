import { TeacherForm } from "@/components/admin/forms";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { requireRole } from "@/lib/auth/session";

export default async function NewTeacher() {
  await requireRole("ADMIN");
  return (
    <>
      <PageHeader title="Add teacher" back={{ href: "/admin/teachers", label: "Teachers" }} />
      <Section><TeacherForm /></Section>
    </>
  );
}

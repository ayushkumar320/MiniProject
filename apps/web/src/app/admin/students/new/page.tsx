import { prisma } from "@stc/db";
import { StudentForm } from "@/components/admin/forms";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { requireRole } from "@/lib/auth/session";

export default async function NewStudent() {
  const admin = await requireRole("ADMIN");
  const classes = await prisma.class.findMany({ where: { institutionId: admin.institutionId }, orderBy: [{ name: "asc" }, { section: "asc" }] });
  return (
    <>
      <PageHeader title="Add student" back={{ href: "/admin/students", label: "Students" }} />
      <Section>
        <StudentForm classes={classes.map((c) => ({ value: c.id, label: `${c.name} · ${c.section} (${c.academicYear})` }))} />
      </Section>
    </>
  );
}

import Link from "next/link";
import { Library } from "lucide-react";
import { prisma } from "@stc/db";
import { deleteSubject } from "@/actions/admin";
import { SubjectForm } from "@/components/admin/forms";
import { ConfirmAction } from "@/components/shared/confirm-action";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";

export default async function SubjectsPage({ searchParams }: PageProps<"/admin/subjects">) {
  const admin = await requireRole("ADMIN");
  const { edit } = await searchParams;
  const subjects = await prisma.subject.findMany({
    where: { institutionId: admin.institutionId },
    include: { teachingAssignments: { include: { class: true } } },
    orderBy: { code: "asc" },
  });
  const editing = subjects.find((s) => s.id === edit);
  return (
    <>
      <PageHeader title="Subjects" description="A subject can be taught in several classes." />
      <Section title={editing ? `Edit ${editing.code}` : "New subject"} className="mb-4"
        actions={editing && <Link href="/admin/subjects" className={buttonVariants({ variant: "ghost", size: "sm" })}>Cancel</Link>}>
        <SubjectForm key={editing?.id ?? "new"} id={editing?.id} defaults={editing && { code: editing.code, name: editing.name }} />
      </Section>
      <DataTable
        caption="Subjects"
        columns={[{ key: "code", header: "Code" }, { key: "name", header: "Name" }, { key: "classes", header: "Taught in" }, { key: "actions", header: "Actions" }]}
        rows={subjects.map((s) => ({
          id: s.id,
          cells: {
            code: s.code,
            name: s.name,
            classes: s.teachingAssignments.length ? s.teachingAssignments.map((t) => `${t.class.name} ${t.class.section}`).join(", ") : "—",
            actions: (
              <span className="flex gap-1">
                <Link href={`/admin/subjects?edit=${s.id}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>Edit</Link>
                <ConfirmAction action={deleteSubject.bind(null, s.id)} variant="ghost" destructive label="Delete"
                  title={`Delete ${s.code}?`} confirmLabel="Delete" success="Subject deleted"
                  description="Subjects with attendance, assessments or assignments can't be deleted." />
              </span>
            ),
          },
        }))}
        empty={<EmptyState icon={Library} title="No subjects yet" />}
      />
    </>
  );
}

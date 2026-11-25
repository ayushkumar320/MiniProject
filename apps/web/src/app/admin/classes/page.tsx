import Link from "next/link";
import { School } from "lucide-react";
import { prisma } from "@stc/db";
import { ClassForm } from "@/components/admin/forms";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { requireRole } from "@/lib/auth/session";

export default async function ClassesPage() {
  const admin = await requireRole("ADMIN");
  const classes = await prisma.class.findMany({
    where: { institutionId: admin.institutionId },
    include: { _count: { select: { students: true, teachingAssignments: true } } },
    orderBy: [{ academicYear: "desc" }, { name: "asc" }, { section: "asc" }],
  });
  return (
    <>
      <PageHeader title="Classes & sections" description="Create a class, then open it to enrol students and assign teachers." />
      <Section title="New class" className="mb-4"><ClassForm /></Section>
      <DataTable
        caption="Classes"
        columns={[
          { key: "name", header: "Class" },
          { key: "section", header: "Section" },
          { key: "year", header: "Academic year" },
          { key: "students", header: "Students", numeric: true },
          { key: "subjects", header: "Subjects assigned", numeric: true },
        ]}
        rows={classes.map((c) => ({
          id: c.id, href: `/admin/classes/${c.id}`,
          cells: { name: c.name, section: c.section, year: c.academicYear, students: c._count.students, subjects: c._count.teachingAssignments },
        }))}
        empty={<EmptyState icon={School} title="No classes yet" description="Add your first class above." />}
      />
      <p className="mt-3 text-xs text-muted-foreground">Enrol students from <Link className="underline" href="/admin/students">a student's page</Link> by choosing their class.</p>
    </>
  );
}

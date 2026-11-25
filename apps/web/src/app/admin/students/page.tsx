import Link from "next/link";
import { GraduationCap, Plus } from "lucide-react";
import { prisma, type Prisma } from "@stc/db";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterBar } from "@/components/shared/filter-bar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";

export default async function StudentsPage({ searchParams }: PageProps<"/admin/students">) {
  const admin = await requireRole("ADMIN");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const classId = typeof sp.classId === "string" ? sp.classId : "";
  const status = typeof sp.status === "string" ? sp.status : "";

  const where: Prisma.StudentProfileWhereInput = {
    user: {
      institutionId: admin.institutionId,
      ...(status && { isActive: status === "active" }),
    },
    ...(classId && { classId }),
    ...(q && {
      OR: [
        { user: { name: { contains: q, mode: "insensitive" } } },
        { user: { email: { contains: q, mode: "insensitive" } } },
        { studentCode: { contains: q, mode: "insensitive" } },
        { rollNumber: q },
      ],
    }),
  };
  const [students, classes] = await Promise.all([
    prisma.studentProfile.findMany({
      where,
      include: { user: true, class: true },
      orderBy: [{ class: { name: "asc" } }, { class: { section: "asc" } }, { rollNumber: "asc" }],
      take: 200,
    }),
    prisma.class.findMany({ where: { institutionId: admin.institutionId }, orderBy: [{ name: "asc" }, { section: "asc" }] }),
  ]);

  return (
    <>
      <PageHeader
        title="Students"
        description={`${students.length} ${students.length === 1 ? "student" : "students"}`}
        actions={<Link href="/admin/students/new" className={buttonVariants({ size: "lg" })}><Plus /> Add student</Link>}
      />
      <FilterBar
        fields={[
          { type: "search", name: "q", label: "Search", value: q, placeholder: "Name, email, ID or roll no." },
          { type: "select", name: "classId", label: "Class", value: classId, allLabel: "All classes",
            options: classes.map((c) => ({ value: c.id, label: `${c.name} · ${c.section}` })) },
          { type: "select", name: "status", label: "Status", value: status, allLabel: "Any status",
            options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Deactivated" }] },
        ]}
      />
      <DataTable
        caption="Students"
        columns={[
          { key: "name", header: "Name" },
          { key: "id", header: "Student ID" },
          { key: "class", header: "Class" },
          { key: "roll", header: "Roll no." },
          { key: "email", header: "Email" },
          { key: "status", header: "Status" },
        ]}
        rows={students.map((s) => ({
          id: s.id,
          href: `/admin/students/${s.userId}`,
          cells: {
            name: s.user.name,
            id: s.studentCode,
            class: s.class ? `${s.class.name} · ${s.class.section}` : <span className="text-muted-foreground">Not enrolled</span>,
            roll: s.rollNumber,
            email: s.user.email,
            status: <StatusBadge status={s.user.isActive ? "ACTIVE" : "INACTIVE"} label={s.user.isActive ? "Active" : "Deactivated"} />,
          },
        }))}
        empty={<EmptyState icon={GraduationCap} title="No students found" description="Try a different search, or add a student." />}
      />
    </>
  );
}

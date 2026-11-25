import Link from "next/link";
import { Plus, Users } from "lucide-react";
import { prisma } from "@stc/db";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterBar } from "@/components/shared/filter-bar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";

export default async function TeachersPage({ searchParams }: PageProps<"/admin/teachers">) {
  const admin = await requireRole("ADMIN");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const department = typeof sp.department === "string" ? sp.department : "";
  const [teachers, departments] = await Promise.all([
    prisma.teacherProfile.findMany({
      where: {
        user: { institutionId: admin.institutionId },
        ...(department && { department }),
        ...(q && {
          OR: [
            { user: { name: { contains: q, mode: "insensitive" } } },
            { user: { email: { contains: q, mode: "insensitive" } } },
            { employeeCode: { contains: q, mode: "insensitive" } },
          ],
        }),
      },
      include: { user: true, teachingAssignments: { include: { class: true, subject: true } } },
      orderBy: { user: { name: "asc" } },
    }),
    prisma.teacherProfile.findMany({ where: { user: { institutionId: admin.institutionId } }, distinct: ["department"], select: { department: true } }),
  ]);
  return (
    <>
      <PageHeader
        title="Teachers"
        description={`${teachers.length} ${teachers.length === 1 ? "teacher" : "teachers"}`}
        actions={<Link href="/admin/teachers/new" className={buttonVariants({ size: "lg" })}><Plus /> Add teacher</Link>}
      />
      <FilterBar
        fields={[
          { type: "search", name: "q", label: "Search", value: q, placeholder: "Name, email or ID" },
          { type: "select", name: "department", label: "Department", value: department, allLabel: "All departments",
            options: departments.map((d) => ({ value: d.department, label: d.department })) },
        ]}
      />
      <DataTable
        caption="Teachers"
        columns={[
          { key: "name", header: "Name" },
          { key: "id", header: "Teacher ID" },
          { key: "dept", header: "Department" },
          { key: "designation", header: "Designation" },
          { key: "load", header: "Classes taught", numeric: true },
          { key: "status", header: "Status" },
        ]}
        rows={teachers.map((t) => ({
          id: t.id,
          href: `/admin/teachers/${t.userId}`,
          cells: {
            name: t.user.name, id: t.employeeCode, dept: t.department, designation: t.designation,
            load: t.teachingAssignments.length,
            status: <StatusBadge status={t.user.isActive ? "ACTIVE" : "INACTIVE"} label={t.user.isActive ? "Active" : "Deactivated"} />,
          },
        }))}
        empty={<EmptyState icon={Users} title="No teachers found" />}
      />
    </>
  );
}

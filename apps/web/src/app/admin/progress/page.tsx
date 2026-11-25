import { prisma } from "@stc/db";
import { FlagList } from "@/components/progress/flag-list";
import { RunEvaluationButton } from "@/components/progress/progress-forms";
import { FilterBar } from "@/components/shared/filter-bar";
import { PageHeader } from "@/components/shared/page-header";
import { requireRole } from "@/lib/auth/session";
import { titleCase } from "@/lib/format";
import { filterOptions } from "@/services/options.service";

export default async function AdminProgress({ searchParams }: PageProps<"/admin/progress">) {
  const admin = await requireRole("ADMIN");
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "active";
  const classId = typeof sp.classId === "string" ? sp.classId : "";
  const [opts, flags] = await Promise.all([
    filterOptions(admin.institutionId),
    prisma.progressFlag.findMany({
      where: {
        student: { user: { institutionId: admin.institutionId }, ...(classId && { classId }) },
        status: status === "active" || !status ? { in: ["OPEN", "IN_REVIEW"] } : (status as "OPEN"),
      },
      include: { rule: true, student: { include: { user: true, class: true } }, _count: { select: { interventions: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  return (
    <>
      <PageHeader title="Progress monitoring" description="Students flagged by warning rules across the institution." actions={<RunEvaluationButton scope="admin" />} />
      <FilterBar fields={[
        { type: "select", name: "status", label: "Status", value: status, allLabel: "Open & in review",
          options: ["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED"].map((s) => ({ value: s, label: titleCase(s) })) },
        { type: "select", name: "classId", label: "Class", value: classId, options: opts.classes, allLabel: "All classes" },
      ]} />
      <FlagList flags={flags} basePath="/admin/progress" />
    </>
  );
}

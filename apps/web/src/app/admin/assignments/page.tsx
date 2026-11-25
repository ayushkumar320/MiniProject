import { FilterBar } from "@/components/shared/filter-bar";
import { PageHeader } from "@/components/shared/page-header";
import { ReportTable } from "@/components/shared/report-table";
import { requireRole } from "@/lib/auth/session";
import { parseFilters } from "@/lib/filters";
import { filterOptions } from "@/services/options.service";
import { buildReport } from "@/services/report.service";

export default async function AdminAssignments({ searchParams }: PageProps<"/admin/assignments">) {
  const admin = await requireRole("ADMIN");
  const f = parseFilters(await searchParams);
  const [opts, report] = await Promise.all([filterOptions(admin.institutionId), buildReport(admin.institutionId, "assignments", f)]);
  return (
    <>
      <PageHeader title="Assignments" description="Submission statistics for every assignment." />
      <FilterBar fields={[
        { type: "select", name: "classId", label: "Class", value: f.classId, options: opts.classes, allLabel: "All classes" },
        { type: "select", name: "subjectId", label: "Subject", value: f.subjectId, options: opts.subjects, allLabel: "All subjects" },
        { type: "date", name: "from", label: "Due from", value: f.from },
        { type: "date", name: "to", label: "Due to", value: f.to },
      ]} />
      <ReportTable report={report} />
    </>
  );
}

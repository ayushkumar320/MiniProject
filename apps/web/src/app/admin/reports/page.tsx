import Link from "next/link";
import { Download } from "lucide-react";
import { FilterBar } from "@/components/shared/filter-bar";
import { PageHeader } from "@/components/shared/page-header";
import { ReportTable } from "@/components/shared/report-table";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { filterQuery, parseFilters } from "@/lib/filters";
import { cn } from "@/lib/utils";
import { filterOptions } from "@/services/options.service";
import { buildReport, reportTypes, type ReportType } from "@/services/report.service";

export default async function Reports({ searchParams }: PageProps<"/admin/reports">) {
  const admin = await requireRole("ADMIN");
  const sp = await searchParams;
  const type = (typeof sp.type === "string" && sp.type in reportTypes ? sp.type : "attendance") as ReportType;
  const f = parseFilters(sp);
  const [opts, report] = await Promise.all([filterOptions(admin.institutionId, f.classId), buildReport(admin.institutionId, type, f)]);
  return (
    <>
      <PageHeader
        title="Reports"
        description="Filter, review and export institutional reports."
        actions={
          <a href={`/api/reports?${filterQuery({ ...f, type })}`} className={buttonVariants({ size: "lg" })} download>
            <Download /> Export CSV
          </a>
        }
      />
      <nav aria-label="Report type" className="-mx-4 mb-4 overflow-x-auto px-4">
        <ul className="flex w-max gap-1 rounded-xl bg-muted p-1">
          {(Object.keys(reportTypes) as ReportType[]).map((t) => (
            <li key={t}>
              <Link
                href={`/admin/reports?${filterQuery({ ...f, type: t })}`}
                aria-current={t === type ? "page" : undefined}
                className={cn("block rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground", t === type && "bg-card text-foreground shadow-xs")}
              >
                {reportTypes[t]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <FilterBar hidden={{ type }} fields={[
        { type: "select", name: "classId", label: "Class", value: f.classId, options: opts.classes, allLabel: "All classes" },
        { type: "select", name: "subjectId", label: "Subject", value: f.subjectId, options: opts.subjects, allLabel: "All subjects" },
        { type: "select", name: "studentId", label: "Student", value: f.studentId, options: opts.students, allLabel: f.classId ? "All students" : "Pick a class first" },
        { type: "date", name: "from", label: "From", value: f.from },
        { type: "date", name: "to", label: "To", value: f.to },
      ]} />
      <ReportTable report={report} />
      <p className="mt-3 text-xs text-muted-foreground">{report.rows.length} rows. For a monthly report, set From/To to the first and last day of the month.</p>
    </>
  );
}

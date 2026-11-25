import { LineChartView } from "@/components/charts/charts";
import { FilterBar } from "@/components/shared/filter-bar";
import { PageHeader } from "@/components/shared/page-header";
import { ReportTable } from "@/components/shared/report-table";
import { Section } from "@/components/shared/section";
import { requireRole } from "@/lib/auth/session";
import { parseFilters } from "@/lib/filters";
import { filterOptions } from "@/services/options.service";
import { buildReport } from "@/services/report.service";
import { attendanceTrend, lateCounts } from "@/services/stats.service";

export default async function AdminAttendance({ searchParams }: PageProps<"/admin/attendance">) {
  const admin = await requireRole("ADMIN");
  const f = parseFilters(await searchParams);
  const inst = await lateCounts(admin.institutionId);
  const [opts, bySubject, byStudent, trend] = await Promise.all([
    filterOptions(admin.institutionId),
    buildReport(admin.institutionId, "subject-attendance", f),
    buildReport(admin.institutionId, "attendance", f),
    attendanceTrend({ class: { institutionId: admin.institutionId }, ...(f.classId && { classId: f.classId }), ...(f.subjectId && { subjectId: f.subjectId }) }, inst.lateCountsAsPresent, 10),
  ]);
  const low = { ...byStudent, title: `Students below ${inst.lowAttendanceThreshold}%`, rows: byStudent.rows.filter((r) => typeof r[7] === "number" && r[7] < inst.lowAttendanceThreshold) };
  return (
    <>
      <PageHeader title="Attendance" description={`Late ${inst.lateCountsAsPresent ? "counts" : "does not count"} as attended · low-attendance threshold ${inst.lowAttendanceThreshold}%`} />
      <FilterBar fields={[
        { type: "select", name: "classId", label: "Class", value: f.classId, options: opts.classes, allLabel: "All classes" },
        { type: "select", name: "subjectId", label: "Subject", value: f.subjectId, options: opts.subjects, allLabel: "All subjects" },
        { type: "date", name: "from", label: "From", value: f.from },
        { type: "date", name: "to", label: "To", value: f.to },
      ]} />
      <div className="space-y-4">
        <Section title="Weekly attendance"><LineChartView data={trend} title="Weekly attendance" suffix="%" max={100} /></Section>
        <Section title="By class and subject"><ReportTable report={bySubject} /></Section>
        <Section title={low.title}><ReportTable report={low} /></Section>
      </div>
    </>
  );
}

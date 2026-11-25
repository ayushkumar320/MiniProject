import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import type { Report } from "@/services/report.service";

export function ReportTable({ report }: { report: Report }) {
  return (
    <DataTable
      caption={report.title}
      columns={report.columns.map((c, i) => ({ key: String(i), header: c, numeric: report.numeric[i] }))}
      rows={report.rows.map((r, i) => ({ id: String(i), cells: Object.fromEntries(r.map((v, j) => [String(j), v])) }))}
      empty={<EmptyState title="No matching records" description="Adjust the filters to see results." />}
    />
  );
}

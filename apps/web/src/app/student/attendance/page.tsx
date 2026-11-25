import { prisma } from "@stc/db";
import { attendancePercentage } from "@stc/core";
import { BarChartView } from "@/components/charts/charts";
import { DataTable } from "@/components/shared/data-table";
import { FilterBar } from "@/components/shared/filter-bar";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { PctValue, StatusBadge } from "@/components/shared/status-badge";
import { requireStudent } from "@/lib/auth/session";
import { fmtDay, parseIsoDay, pct } from "@/lib/format";
import { parseFilters } from "@/lib/filters";

export default async function MyAttendance({ searchParams }: PageProps<"/student/attendance">) {
  const me = await requireStudent();
  const { subjectId, from, to } = parseFilters(await searchParams);
  const inst = await prisma.institution.findUniqueOrThrow({ where: { id: me.institutionId } });
  const all = await prisma.attendanceRecord.findMany({
    where: { studentId: me.studentId },
    include: { session: { include: { subject: true } } },
    orderBy: { session: { date: "desc" } },
  });
  const subjects = [...new Map(all.map((r) => [r.session.subjectId, r.session.subject])).values()].sort((a, b) => a.code.localeCompare(b.code));
  const history = all.filter((r) =>
    (!subjectId || r.session.subjectId === subjectId) &&
    (!from || r.session.date >= parseIsoDay(from)) && (!to || r.session.date <= parseIsoDay(to)));
  const overall = attendancePercentage(all.map((r) => r.status), inst.lateCountsAsPresent);
  const bySubject = subjects.map((s) => {
    const st = all.filter((r) => r.session.subjectId === s.id).map((r) => r.status);
    return { s, n: st.length, p: st.filter((x) => x === "PRESENT").length, l: st.filter((x) => x === "LATE").length, a: st.filter((x) => x === "ABSENT").length, pct: attendancePercentage(st, inst.lateCountsAsPresent) };
  });
  return (
    <>
      <PageHeader title="My attendance" description={`Late ${inst.lateCountsAsPresent ? "counts" : "does not count"} as attended. Required: ${inst.lowAttendanceThreshold}%.`} />
      <div className="space-y-4">
        <StatGrid>
          <StatCard label="Overall" value={pct(overall)} tone={overall !== null && overall < inst.lowAttendanceThreshold ? "warning" : "default"} hint={overall !== null && overall < inst.lowAttendanceThreshold ? "Below the requirement" : "On track"} />
          <StatCard label="Present" value={all.filter((r) => r.status === "PRESENT").length} />
          <StatCard label="Late" value={all.filter((r) => r.status === "LATE").length} />
          <StatCard label="Absent" value={all.filter((r) => r.status === "ABSENT").length} />
        </StatGrid>
        <div className="grid gap-4 lg:grid-cols-2">
          <Section title="By subject">
            <BarChartView data={bySubject.filter((b) => b.pct !== null).map((b) => ({ label: b.s.code, value: b.pct! }))} title="Attendance by subject" suffix="%" max={100} />
          </Section>
          <DataTable
            caption="Subject-wise attendance"
            columns={[{ key: "s", header: "Subject" }, { key: "n", header: "Sessions", numeric: true }, { key: "a", header: "Absent", numeric: true }, { key: "pct", header: "Attendance", numeric: true }]}
            rows={bySubject.map((b) => ({ id: b.s.id, cells: { s: `${b.s.code} ${b.s.name}`, n: b.n, a: b.a, pct: <PctValue value={b.pct} low={inst.lowAttendanceThreshold} /> } }))}
          />
        </div>
        <Section title="History">
          <FilterBar fields={[
            { type: "select", name: "subjectId", label: "Subject", value: subjectId, allLabel: "All subjects", options: subjects.map((s) => ({ value: s.id, label: `${s.code} ${s.name}` })) },
            { type: "date", name: "from", label: "From", value: from },
            { type: "date", name: "to", label: "To", value: to },
          ]} />
          <DataTable
            caption="Attendance history"
            columns={[{ key: "d", header: "Date" }, { key: "s", header: "Subject" }, { key: "st", header: "Status" }]}
            rows={history.map((r) => ({ id: r.id, cells: { d: fmtDay(r.session.date, "EEE, d MMM yyyy"), s: r.session.subject.code, st: <StatusBadge status={r.status} /> } }))}
          />
        </Section>
      </div>
    </>
  );
}

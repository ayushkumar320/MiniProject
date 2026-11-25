import { CalendarCheck } from "lucide-react";
import { prisma } from "@stc/db";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterBar } from "@/components/shared/filter-bar";
import { NativeSelect } from "@/components/forms/native-select";
import { PageHeader } from "@/components/shared/page-header";
import { ReportTable } from "@/components/shared/report-table";
import { Section } from "@/components/shared/section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireTeacher } from "@/lib/auth/session";
import { fmtDay, parseIsoDay, todayIso } from "@/lib/format";
import { parseFilters } from "@/lib/filters";
import { teachingAssignmentsFor } from "@/services/access";
import { buildReport } from "@/services/report.service";

export default async function AttendanceHome({ searchParams }: PageProps<"/teacher/attendance">) {
  const me = await requireTeacher();
  const sp = await searchParams;
  const { from, to } = parseFilters(sp);
  const tas = await teachingAssignmentsFor(me.teacherId);
  const ta = tas.find((t) => t.id === sp.ta);
  const pairs = (ta ? [ta] : tas).map((t) => ({ classId: t.classId, subjectId: t.subjectId }));
  const sessions = pairs.length
    ? await prisma.attendanceSession.findMany({
        where: { OR: pairs, ...((from || to) && { date: { ...(from && { gte: parseIsoDay(from) }), ...(to && { lte: parseIsoDay(to) }) } }) },
        include: { class: true, subject: true, records: { select: { status: true } } },
        orderBy: { date: "desc" },
        take: 60,
      })
    : [];
  const summary = ta ? await buildReport(me.institutionId, "attendance", { classId: ta.classId, subjectId: ta.subjectId, from, to }) : null;
  const options = tas.map((t) => ({ value: t.id, label: `${t.class.name} ${t.class.section} · ${t.subject.code}` }));

  return (
    <>
      <PageHeader title="Attendance" description="Take today's attendance or review past sessions." />
      <Section title="Take attendance" className="mb-4">
        <form action="/teacher/attendance/take" className="grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
          <label className="grid gap-1.5 text-sm font-medium">Class & subject
            <NativeSelect name="ta" required defaultValue={ta?.id}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</NativeSelect>
          </label>
          <label className="grid gap-1.5 text-sm font-medium">Date
            <Input type="date" name="date" defaultValue={todayIso()} max={todayIso()} className="h-10" required />
          </label>
          <Button type="submit" className="h-10">Open register</Button>
        </form>
      </Section>

      <FilterBar fields={[
        { type: "select", name: "ta", label: "Class & subject", value: ta?.id, options, allLabel: "All my classes" },
        { type: "date", name: "from", label: "From", value: from },
        { type: "date", name: "to", label: "To", value: to },
      ]} />

      {summary && (
        <Section title="Student-wise summary" description="Set From/To to a month for a monthly report." className="mb-4">
          <ReportTable report={summary} />
        </Section>
      )}

      <DataTable
        caption="Attendance sessions"
        columns={[
          { key: "date", header: "Date" }, { key: "class", header: "Class" }, { key: "subject", header: "Subject" },
          { key: "p", header: "Present", numeric: true }, { key: "l", header: "Late", numeric: true }, { key: "a", header: "Absent", numeric: true },
        ]}
        rows={sessions.map((s) => ({
          id: s.id, href: `/teacher/attendance/${s.id}`,
          cells: {
            date: fmtDay(s.date, "EEE, d MMM yyyy"), class: `${s.class.name} ${s.class.section}`, subject: s.subject.code,
            p: s.records.filter((r) => r.status === "PRESENT").length,
            l: s.records.filter((r) => r.status === "LATE").length,
            a: s.records.filter((r) => r.status === "ABSENT").length,
          },
        }))}
        empty={<EmptyState icon={CalendarCheck} title="No sessions yet" description="Attendance you take appears here." />}
      />
    </>
  );
}

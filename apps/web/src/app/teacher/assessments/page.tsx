import Link from "next/link";
import { BookOpenCheck, ListChecks, Plus } from "lucide-react";
import { prisma } from "@stc/db";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterBar } from "@/components/shared/filter-bar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { requireTeacher } from "@/lib/auth/session";
import { fmtDay, pct, titleCase } from "@/lib/format";
import { teachingAssignmentsFor } from "@/services/access";
import { assessmentStats } from "@/services/stats.service";

export default async function Assessments({ searchParams }: PageProps<"/teacher/assessments">) {
  const me = await requireTeacher();
  const sp = await searchParams;
  const tas = await teachingAssignmentsFor(me.teacherId);
  const ta = tas.find((t) => t.id === sp.ta);
  const pairs = (ta ? [ta] : tas).map((t) => ({ classId: t.classId, subjectId: t.subjectId }));
  const items = pairs.length
    ? await prisma.assessment.findMany({ where: { OR: pairs }, include: { class: true, subject: true, marks: true }, orderBy: { date: "desc" } })
    : [];
  return (
    <>
      <PageHeader title="Assessments" description="Create assessments, enter marks and publish results."
        actions={<>
          <Link href="/teacher/assessments/quiz/new" className={buttonVariants({ size: "lg", variant: "outline" })}><ListChecks /> New quiz</Link>
          <Link href="/teacher/assessments/new" className={buttonVariants({ size: "lg" })}><Plus /> New assessment</Link>
        </>} />
      <FilterBar fields={[{ type: "select", name: "ta", label: "Class & subject", value: ta?.id, allLabel: "All my classes",
        options: tas.map((t) => ({ value: t.id, label: `${t.class.name} ${t.class.section} · ${t.subject.code}` })) }]} />
      <DataTable
        caption="Assessments"
        columns={[
          { key: "title", header: "Assessment" }, { key: "class", header: "Class" }, { key: "type", header: "Type" }, { key: "date", header: "Date" },
          { key: "max", header: "Max", numeric: true }, { key: "avg", header: "Average", numeric: true },
          { key: "hl", header: "High / Low", numeric: true }, { key: "status", header: "Status" },
        ]}
        rows={items.map((a) => {
          const s = assessmentStats(a);
          return {
            id: a.id, href: `/teacher/assessments/${a.id}`,
            cells: {
              title: a.title, class: `${a.class.name} ${a.class.section} · ${a.subject.code}`, type: a.questions ? (a.status === "DRAFT" ? "Quiz · live" : "Quiz · online") : titleCase(a.type), date: fmtDay(a.date),
              max: Number(a.maxMarks), avg: pct(s.average), hl: s.count ? `${s.highest}% / ${s.lowest}%` : "—", status: <StatusBadge status={a.status} />,
            },
          };
        })}
        empty={<EmptyState icon={BookOpenCheck} title="No assessments yet" action={<Link href="/teacher/assessments/new" className={buttonVariants()}>Create one</Link>} />}
      />
    </>
  );
}

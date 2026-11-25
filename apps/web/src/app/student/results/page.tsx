import { BookOpen } from "lucide-react";
import { prisma } from "@stc/db";
import { average, markPercentage } from "@stc/core";
import { BarChartView } from "@/components/charts/charts";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterBar } from "@/components/shared/filter-bar";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { StatusBadge } from "@/components/shared/status-badge";
import { requireStudent } from "@/lib/auth/session";
import { fmtDay, titleCase } from "@/lib/format";

export default async function MyResults({ searchParams }: PageProps<"/student/results">) {
  const me = await requireStudent();
  const sp = await searchParams;
  const subjectId = typeof sp.subjectId === "string" ? sp.subjectId : "";
  // Only this student's marks, only for published assessments.
  const marks = await prisma.mark.findMany({
    where: { studentId: me.studentId, assessment: { status: "PUBLISHED" } },
    include: { assessment: { include: { subject: true } } },
    orderBy: { assessment: { date: "desc" } },
  });
  const subjects = [...new Map(marks.map((m) => [m.assessment.subjectId, m.assessment.subject])).values()];
  const pctOf = (m: (typeof marks)[number]) => (m.isAbsent || m.obtained === null ? null : markPercentage(Number(m.obtained), Number(m.assessment.maxMarks)));
  const shown = marks.filter((m) => !subjectId || m.assessment.subjectId === subjectId);
  const bySubject = subjects.map((s) => ({ label: s.code, value: average(marks.filter((m) => m.assessment.subjectId === s.id).map(pctOf).filter((v): v is number => v !== null)) ?? 0 }));
  return (
    <>
      <PageHeader title="My results" description="Published marks and teacher feedback." />
      {marks.length === 0 ? <EmptyState icon={BookOpen} title="No results yet" description="Results appear here once your teachers publish them." /> : (
        <div className="space-y-4">
          <Section title="Average by subject"><BarChartView data={bySubject} title="Average by subject" suffix="%" max={100} /></Section>
          <FilterBar fields={[{ type: "select", name: "subjectId", label: "Subject", value: subjectId, allLabel: "All subjects", options: subjects.map((s) => ({ value: s.id, label: `${s.code} ${s.name}` })) }]} />
          <ul className="grid gap-3 md:grid-cols-2">
            {shown.map((m) => {
              const p = pctOf(m);
              return (
                <li key={m.id} className="rounded-2xl border bg-card p-4 shadow-xs">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{m.assessment.title}</p>
                      <p className="text-xs text-muted-foreground">{m.assessment.subject.code} · {titleCase(m.assessment.type)} · {fmtDay(m.assessment.date)}</p>
                    </div>
                    {m.isAbsent ? <StatusBadge status="ABSENT" /> : (
                      <div className="text-right">
                        <p className="text-xl font-semibold tabular-nums">{p}%</p>
                        <p className="text-xs text-muted-foreground tabular-nums">{Number(m.obtained)} / {Number(m.assessment.maxMarks)}</p>
                      </div>
                    )}
                  </div>
                  {m.feedback && <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-sm"><span className="font-medium">Feedback: </span>{m.feedback}</p>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </>
  );
}

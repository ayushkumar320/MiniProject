import { CalendarCheck, ClipboardList, BookOpenCheck, Sprout } from "lucide-react";
import { prisma } from "@stc/db";
import { AiSummaryCard } from "@/components/ai";
import { LineChartView } from "@/components/charts/charts";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { requireStudent } from "@/lib/auth/session";
import { pct } from "@/lib/format";
import { aiConfigured } from "@/lib/quiz-ai";
import { computeIndicators } from "@/services/progress.service";

export default async function MyProgress() {
  const me = await requireStudent();
  const [ind, inst] = await Promise.all([
    computeIndicators([me.studentId]).then((m) => m.get(me.studentId)!),
    prisma.institution.findUniqueOrThrow({ where: { id: me.institutionId }, include: { warningRules: true } }),
  ]);
  const marksRule = Number(inst.warningRules.find((r) => r.kind === "LOW_AVERAGE_MARKS")?.threshold ?? 40);
  // Friendly, actionable guidance — not labels.
  const tips: string[] = [];
  if (ind.attendancePct !== null && ind.attendancePct < inst.lowAttendanceThreshold)
    tips.push(`Attendance is ${ind.attendancePct}%; the requirement is ${inst.lowAttendanceThreshold}%. Attending every class for the next few weeks will bring it up.`);
  if (ind.missingAssignments > 0)
    tips.push(`${ind.missingAssignments} past-due assignment(s) haven't been submitted. Late submissions are still accepted.`);
  if (ind.averageMarkPct !== null && ind.averageMarkPct < marksRule)
    tips.push("Your average is below where it should be. Your teachers can help — send them a message.");
  return (
    <>
      <PageHeader title="My progress" description="How you're doing across attendance, assessments and assignments." />
      <div className="space-y-4">
        <StatGrid>
          <StatCard label="Attendance" value={pct(ind.attendancePct)} icon={CalendarCheck} hint={`${ind.sessions} sessions`} />
          <StatCard label="Average marks" value={pct(ind.averageMarkPct)} icon={BookOpenCheck} hint={`${ind.trend.length} assessments`} />
          <StatCard label="Assignment completion" value={pct(ind.completionPct)} icon={ClipboardList} />
          <StatCard label="Missing work" value={ind.missingAssignments} icon={ClipboardList} tone={ind.missingAssignments ? "warning" : "default"} />
        </StatGrid>
        {aiConfigured() && <AiSummaryCard studentId={me.studentId} audience="student" />}
        <Section title="Performance trend" description="Each published assessment, oldest to newest">
          <LineChartView data={ind.trend.map((t) => ({ label: `${t.subject} ${t.label}`, value: t.pct }))} title="Your assessment scores" suffix="%" max={100} />
        </Section>
        <Section title="Suggestions">
          {tips.length === 0 ? (
            <p className="flex items-center gap-2 text-sm"><Sprout className="size-5 text-primary" aria-hidden="true" /> You're on track. Keep it up!</p>
          ) : (
            <ul className="list-disc space-y-2 pl-5 text-sm">{tips.map((t) => <li key={t}>{t}</li>)}</ul>
          )}
        </Section>
      </div>
    </>
  );
}

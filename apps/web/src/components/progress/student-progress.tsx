import { CalendarCheck, ClipboardList, BookOpenCheck, TriangleAlert } from "lucide-react";
import { prisma } from "@stc/db";
import { attendancePercentage, ruleLabels } from "@stc/core";
import { AiSummaryCard } from "@/components/ai";
import { LineChartView, BarChartView } from "@/components/charts/charts";
import { Section } from "@/components/shared/section";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { fmtDateTime, fmtDay, pct, titleCase } from "@/lib/format";
import { aiConfigured } from "@/lib/quiz-ai";
import { computeIndicators } from "@/services/progress.service";
import { CompleteInterventionButton, FlagReviewForm, InterventionForm } from "./progress-forms";

/** Full progress view for one student. Callers must authorize access before rendering. */
export async function StudentProgress({ studentId }: { studentId: string }) {
  const student = await prisma.studentProfile.findUniqueOrThrow({
    where: { id: studentId },
    include: { user: { include: { institution: true } }, class: true },
  });
  const inst = student.user.institution;
  const [ind, flags, interventions, records] = await Promise.all([
    computeIndicators([studentId]).then((m) => m.get(studentId)!),
    prisma.progressFlag.findMany({
      where: { studentId },
      include: { rule: true, reviewedBy: { select: { name: true } } },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    }),
    prisma.intervention.findMany({
      where: { studentId },
      include: { recordedBy: { select: { name: true } }, flag: { include: { rule: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.attendanceRecord.findMany({ where: { studentId }, select: { status: true, session: { select: { subject: { select: { code: true } } } } } }),
  ]);
  const bySubject = [...new Set(records.map((r) => r.session.subject.code))].sort().map((code) => ({
    label: code,
    value: attendancePercentage(records.filter((r) => r.session.subject.code === code).map((r) => r.status), inst.lateCountsAsPresent)!,
  }));
  const open = flags.filter((f) => f.status === "OPEN" || f.status === "IN_REVIEW");

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {student.studentCode} · {student.class ? `${student.class.name} · ${student.class.section}` : "Not enrolled"} · Roll {student.rollNumber ?? "—"}
      </p>
      <StatGrid>
        <StatCard label="Attendance" value={pct(ind.attendancePct)} icon={CalendarCheck}
          tone={ind.attendancePct !== null && ind.attendancePct < inst.lowAttendanceThreshold ? "warning" : "default"}
          hint={`${ind.present} present · ${ind.late} late · ${ind.absent} absent`} />
        <StatCard label="Average marks" value={pct(ind.averageMarkPct)} icon={BookOpenCheck} hint={`${ind.trend.length} published assessments`} />
        <StatCard label="Assignment completion" value={pct(ind.completionPct)} icon={ClipboardList} hint={`${ind.submitted} of ${ind.assignmentsDue} past-due submitted`} />
        <StatCard label="Active warnings" value={open.length} icon={TriangleAlert} tone={open.length ? "warning" : "default"} />
      </StatGrid>

      {aiConfigured() && <AiSummaryCard studentId={studentId} audience="staff" />}

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Performance trend" description="Each published assessment, oldest to newest">
          <LineChartView data={ind.trend.map((t) => ({ label: `${t.subject} ${t.label}`, value: t.pct }))} title="Assessment percentages" suffix="%" max={100} />
        </Section>
        <Section title="Attendance by subject">
          <BarChartView data={bySubject} title="Attendance by subject" suffix="%" max={100} />
        </Section>
      </div>

      <Section title="Warnings" description="Each warning names the rule that triggered it. Your review decides what happens next.">
        {flags.length === 0 ? (
          <p className="text-sm text-muted-foreground">No warnings for this student.</p>
        ) : (
          <ul className="space-y-3">
            {flags.map((f) => (
              <li key={f.id} className="rounded-xl border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{ruleLabels[f.rule.kind]}</p>
                  <StatusBadge status={f.status} />
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{f.explanation}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Raised {fmtDay(f.createdAt)}{f.reviewedBy && ` · Last reviewed by ${f.reviewedBy.name} on ${fmtDay(f.reviewedAt!)}`}
                </p>
                <FlagReviewForm key={`${f.id}-${f.status}`} flagId={f.id} status={f.status} note={f.reviewNote} />
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
          Suggested next step: review the student's attendance and recent work, talk with them, and record what was agreed below.
        </p>
      </Section>

      <Section title="Follow-ups & mentoring">
        <InterventionForm
          studentId={studentId}
          flags={open.map((f) => ({ value: f.id, label: ruleLabels[f.rule.kind] }))}
        />
        <ul className="mt-5 space-y-3">
          {interventions.length === 0 && <li className="text-sm text-muted-foreground">No follow-ups recorded yet.</li>}
          {interventions.map((i) => (
            <li key={i.id} className="rounded-xl border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">
                  {titleCase(i.type)}{i.flag && <span className="font-normal text-muted-foreground"> · {ruleLabels[i.flag.rule.kind]}</span>}
                </p>
                {i.completedAt ? <StatusBadge status="RESOLVED" label="Done" /> : i.followUpDate ? <StatusBadge status="OPEN" label={`Follow up ${fmtDay(i.followUpDate)}`} /> : null}
              </div>
              <p className="mt-1 text-sm whitespace-pre-line">{i.notes}</p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">{i.recordedBy.name} · {fmtDateTime(i.createdAt)}</p>
                {!i.completedAt && <CompleteInterventionButton id={i.id} />}
              </div>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

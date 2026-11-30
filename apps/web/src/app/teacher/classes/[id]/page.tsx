import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@stc/db";
import { average } from "@stc/core";
import { ClassInsightsCard } from "@/components/ai";
import { BarChartView, LineChartView } from "@/components/charts/charts";
import { DataTable } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { PctValue } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { requireTeacher } from "@/lib/auth/session";
import { pct } from "@/lib/format";
import { aiConfigured } from "@/lib/quiz-ai";
import { computeIndicators } from "@/services/progress.service";
import { assessmentStats, attendanceTrend } from "@/services/stats.service";

export default async function ClassView({ params }: PageProps<"/teacher/classes/[id]">) {
  const me = await requireTeacher();
  const { id } = await params;
  const ta = await prisma.teachingAssignment.findUnique({
    where: { id },
    include: { class: { include: { institution: { include: { warningRules: { where: { kind: "LOW_AVERAGE_MARKS" } } } } } }, subject: true },
  });
  if (!ta || ta.teacherId !== me.teacherId) notFound();
  const inst = ta.class.institution;
  const lowMarks = Number(inst.warningRules[0]?.threshold ?? 40);
  const students = await prisma.studentProfile.findMany({
    where: { classId: ta.classId, user: { isActive: true } }, include: { user: true }, orderBy: { rollNumber: "asc" },
  });
  const [ind, assessments, trend, openFlags] = await Promise.all([
    computeIndicators(students.map((s) => s.id), ta.subjectId),
    prisma.assessment.findMany({ where: { classId: ta.classId, subjectId: ta.subjectId, status: "PUBLISHED" }, include: { marks: true }, orderBy: { date: "asc" } }),
    attendanceTrend({ classId: ta.classId, subjectId: ta.subjectId }, inst.lateCountsAsPresent),
    prisma.progressFlag.findMany({ where: { studentId: { in: students.map((s) => s.id) }, status: { in: ["OPEN", "IN_REVIEW"] } }, select: { studentId: true } }),
  ]);
  const all = [...ind.values()];
  return (
    <>
      <PageHeader
        title={`${ta.subject.name}`}
        description={`${ta.class.name} · Section ${ta.class.section} · ${students.length} students`}
        back={{ href: "/teacher/classes", label: "My classes" }}
        actions={
          <>
            <Link href={`/teacher/attendance/take?ta=${ta.id}`} className={buttonVariants({ size: "lg" })}>Take attendance</Link>
            <Link href="/teacher/assessments/new" className={buttonVariants({ variant: "outline", size: "lg" })}>New assessment</Link>
          </>
        }
      />
      <div className="space-y-4">
        <StatGrid>
          <StatCard label="Class attendance" value={pct(average(all.map((i) => i.attendancePct).filter((v): v is number => v !== null)))} />
          <StatCard label="Class average" value={pct(average(all.map((i) => i.averageMarkPct).filter((v): v is number => v !== null)))} />
          <StatCard label="Assignment completion" value={pct(average(all.map((i) => i.completionPct).filter((v): v is number => v !== null)))} />
          <StatCard label="Students with warnings" value={new Set(openFlags.map((f) => f.studentId)).size} tone={openFlags.length ? "warning" : "default"} />
        </StatGrid>
        {aiConfigured() && <ClassInsightsCard teachingAssignmentId={ta.id} />}
        <div className="grid gap-4 lg:grid-cols-2">
          <Section title="Weekly attendance"><LineChartView data={trend} title="Weekly attendance" suffix="%" max={100} /></Section>
          <Section title="Average by assessment">
            <BarChartView data={assessments.map((a) => ({ label: a.title, value: assessmentStats(a).average ?? 0 }))} title="Class average by assessment" suffix="%" max={100} />
          </Section>
        </div>
        <Section title="Students" description={`Figures for ${ta.subject.code} only. ↓ marks values below the threshold.`}>
          <DataTable
            caption="Students in this class"
            columns={[
              { key: "name", header: "Student" }, { key: "roll", header: "Roll" },
              { key: "att", header: "Attendance", numeric: true }, { key: "avg", header: "Average", numeric: true },
              { key: "done", header: "Assignments", numeric: true }, { key: "flag", header: "Warnings", numeric: true },
            ]}
            rows={students.map((s) => {
              const i = ind.get(s.id)!;
              return {
                id: s.id, href: `/teacher/progress/${s.id}`,
                cells: {
                  name: s.user.name, roll: s.rollNumber,
                  att: <PctValue value={i.attendancePct} low={inst.lowAttendanceThreshold} />,
                  avg: <PctValue value={i.averageMarkPct} low={lowMarks} />,
                  done: `${i.submitted}/${i.assignmentsDue}`,
                  flag: openFlags.filter((f) => f.studentId === s.id).length || "—",
                },
              };
            })}
          />
        </Section>
      </div>
    </>
  );
}

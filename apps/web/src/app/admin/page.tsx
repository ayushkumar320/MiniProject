import Link from "next/link";
import {
  BookOpenCheck, CalendarCheck, ClipboardList, GraduationCap, HeartHandshake, Library, Plus, School, Users,
} from "lucide-react";
import { BarChartView, LineChartView } from "@/components/charts/charts";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { fmtDateTime, pct } from "@/lib/format";
import { institutionOverview, recentActivity } from "@/services/stats.service";

export default async function AdminOverview() {
  const admin = await requireRole("ADMIN");
  const [{ institution, kpis, charts }, activity] = await Promise.all([
    institutionOverview(admin.institutionId),
    recentActivity(admin.institutionId),
  ]);
  const lowAttendance = kpis.attendancePct !== null && kpis.attendancePct < institution.lowAttendanceThreshold;

  return (
    <>
      <PageHeader
        title={`Good to see you, ${admin.name.split(" ")[0]}`}
        description={institution.name}
        actions={
          <>
            <Link href="/admin/students/new" className={buttonVariants({ size: "lg" })}><Plus /> Student</Link>
            <Link href="/admin/teachers/new" className={buttonVariants({ variant: "outline", size: "lg" })}><Plus /> Teacher</Link>
            <Link href="/admin/classes" className={buttonVariants({ variant: "outline", size: "lg" })}><Plus /> Class</Link>
          </>
        }
      />
      <div className="space-y-4">
        <StatGrid>
          <StatCard label="Students" value={kpis.students} icon={GraduationCap} />
          <StatCard label="Teachers" value={kpis.teachers} icon={Users} />
          <StatCard label="Classes" value={kpis.classes} icon={School} />
          <StatCard label="Subjects" value={kpis.subjects} icon={Library} />
          <StatCard label="Overall attendance" value={pct(kpis.attendancePct)} icon={CalendarCheck}
            tone={lowAttendance ? "warning" : "default"} hint={`Threshold ${institution.lowAttendanceThreshold}%`} />
          <StatCard label="Average performance" value={pct(kpis.averagePct)} icon={BookOpenCheck} hint="Published assessments" />
          <StatCard label="Awaiting review" value={kpis.pendingReview} icon={ClipboardList} hint="Assignment submissions" />
          <StatCard label="Need attention" value={kpis.flaggedStudents} icon={HeartHandshake}
            tone={kpis.flaggedStudents ? "warning" : "default"} hint={<Link className="underline" href="/admin/progress">Review flags</Link>} />
        </StatGrid>

        <div className="grid gap-4 lg:grid-cols-2">
          <Section title="Attendance trend" description="Weekly attendance %, last 8 weeks">
            <LineChartView data={charts.attendanceTrend} title="Weekly attendance" suffix="%" max={100} />
          </Section>
          <Section title="Academic performance" description="Average % by subject">
            <BarChartView data={charts.performanceBySubject} title="Average by subject" suffix="%" max={100} />
          </Section>
          <Section title="Students per class">
            <BarChartView data={charts.classDistribution} title="Students per class" />
          </Section>
          <Section title="Assignment submissions" description="Missing = past-due with no submission">
            <BarChartView data={charts.submissions} title="Submissions by status" />
          </Section>
        </div>

        <Section title="Recent activity" description="Sensitive changes are logged for accountability.">
          {activity.length === 0 ? (
            <p className="text-sm text-muted-foreground">No activity yet.</p>
          ) : (
            <ul className="divide-y">
              {activity.map((a) => (
                <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
                  <span><span className="font-medium">{a.actor.name}</span> <span className="text-muted-foreground">· {a.action.replace(/[._]/g, " ")}</span></span>
                  <time className="text-xs text-muted-foreground">{fmtDateTime(a.createdAt)}</time>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}

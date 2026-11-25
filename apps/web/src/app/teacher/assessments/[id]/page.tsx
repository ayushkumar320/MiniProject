import { notFound } from "next/navigation";
import { prisma } from "@stc/db";
import { deleteAssessment } from "@/actions/teaching";
import { AssessmentForm } from "@/components/teacher/forms";
import { MarksSheet } from "@/components/teacher/marks-sheet";
import { ConfirmAction } from "@/components/shared/confirm-action";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { requireTeacher } from "@/lib/auth/session";
import { fmtDateTime, fmtDay, pct, titleCase, toIsoDay } from "@/lib/format";
import { assessmentStats } from "@/services/stats.service";

export default async function AssessmentPage({ params }: PageProps<"/teacher/assessments/[id]">) {
  const me = await requireTeacher();
  const { id } = await params;
  const a = await prisma.assessment.findUnique({ where: { id }, include: { class: true, subject: true, marks: true } });
  if (!a) notFound();
  const ta = await prisma.teachingAssignment.findUnique({ where: { classId_subjectId: { classId: a.classId, subjectId: a.subjectId } } });
  if (!ta || ta.teacherId !== me.teacherId) notFound();
  const students = await prisma.studentProfile.findMany({ where: { classId: a.classId, user: { isActive: true } }, include: { user: true }, orderBy: { rollNumber: "asc" } });
  const stats = assessmentStats(a);
  const published = a.status === "PUBLISHED";
  const max = Number(a.maxMarks);

  return (
    <>
      <PageHeader
        title={a.title}
        description={<span className="inline-flex flex-wrap items-center gap-2">{a.class.name} {a.class.section} · {a.subject.code} · {titleCase(a.type)} · {fmtDay(a.date)} · out of {max} <StatusBadge status={a.status} /></span>}
        back={{ href: "/teacher/assessments", label: "Assessments" }}
        actions={!published && (
          <ConfirmAction action={deleteAssessment.bind(null, a.id)} destructive label="Delete" redirectTo="/teacher/assessments"
            title="Delete this draft assessment?" confirmLabel="Delete" success="Assessment deleted" description="Entered marks will be removed. This can't be undone." />
        )}
      />
      <div className="space-y-4">
        <StatGrid>
          <StatCard label="Marks entered" value={`${a.marks.filter((m) => m.obtained !== null || m.isAbsent).length}/${students.length}`} />
          <StatCard label="Class average" value={pct(stats.average)} />
          <StatCard label="Highest" value={pct(stats.highest)} />
          <StatCard label="Lowest" value={pct(stats.lowest)} />
        </StatGrid>
        {published && <p className="rounded-xl bg-accent px-4 py-3 text-sm text-accent-foreground">Published {a.publishedAt && fmtDateTime(a.publishedAt)}. Students can see their own marks. Changes need a reason and are audited.</p>}
        {!published && (
          <Section title="Details">
            <AssessmentForm classes={[]} today="" edit={{ id: a.id, title: a.title, type: a.type, date: toIsoDay(a.date), maxMarks: max }} />
          </Section>
        )}
        <Section title="Marks">
          <MarksSheet
            assessmentId={a.id} maxMarks={max} published={published}
            initial={students.map((s) => {
              const m = a.marks.find((x) => x.studentId === s.id);
              return { studentId: s.id, name: s.user.name, roll: s.rollNumber, obtained: m?.obtained != null ? String(Number(m.obtained)) : "", isAbsent: m?.isAbsent ?? false, feedback: m?.feedback ?? "" };
            })}
          />
        </Section>
      </div>
    </>
  );
}

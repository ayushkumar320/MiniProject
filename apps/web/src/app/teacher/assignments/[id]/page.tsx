import { notFound } from "next/navigation";
import { Download, Paperclip } from "lucide-react";
import { prisma } from "@stc/db";
import { ReviewForm } from "@/components/teacher/forms";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { requireTeacher } from "@/lib/auth/session";
import { fmtDateTime } from "@/lib/format";

export default async function AssignmentPage({ params }: PageProps<"/teacher/assignments/[id]">) {
  const me = await requireTeacher();
  const { id } = await params;
  const a = await prisma.assignment.findUnique({
    where: { id },
    include: { class: true, subject: true, attachment: true, submissions: { include: { file: true } } },
  });
  if (!a) notFound();
  const ta = await prisma.teachingAssignment.findUnique({ where: { classId_subjectId: { classId: a.classId, subjectId: a.subjectId } } });
  if (!ta || ta.teacherId !== me.teacherId) notFound();
  const students = await prisma.studentProfile.findMany({ where: { classId: a.classId, user: { isActive: true } }, include: { user: true }, orderBy: { rollNumber: "asc" } });
  const past = a.dueAt < new Date();
  const subs = a.submissions;

  return (
    <>
      <PageHeader title={a.title} description={`${a.class.name} ${a.class.section} · ${a.subject.code} · due ${fmtDateTime(a.dueAt)}`} back={{ href: "/teacher/assignments", label: "Assignments" }} />
      <div className="space-y-4">
        <StatGrid>
          <StatCard label="Submitted" value={`${subs.length}/${students.length}`} />
          <StatCard label="Late" value={subs.filter((s) => s.isLate).length} />
          <StatCard label="Reviewed" value={subs.filter((s) => s.status === "REVIEWED").length} />
          <StatCard label={past ? "Missing" : "Not yet submitted"} value={students.length - subs.length} tone={past && students.length - subs.length ? "warning" : "default"} />
        </StatGrid>
        <Section title="Instructions">
          <p className="text-sm whitespace-pre-line">{a.description}</p>
          {a.attachment && (
            <a href={`/api/files/${a.attachment.id}`} className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
              <Paperclip className="size-4" aria-hidden="true" /> {a.attachment.originalName}
            </a>
          )}
        </Section>
        <Section title="Submissions">
          <ul className="divide-y">
            {students.map((st) => {
              const s = subs.find((x) => x.studentId === st.id);
              return (
                <li key={st.id} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium"><span className="text-muted-foreground tabular-nums">{st.rollNumber} · </span>{st.user.name}</p>
                    <StatusBadge status={s ? s.status : "NOT_SUBMITTED"} label={s ? undefined : past ? "Missing" : "Not submitted"} />
                  </div>
                  {s && (
                    <div className="mt-2 space-y-2">
                      <p className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        Submitted {fmtDateTime(s.submittedAt)}{s.isLate && " (late)"}
                        <a href={`/api/files/${s.file.id}`} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                          <Download className="size-3.5" aria-hidden="true" /> {s.file.originalName}
                        </a>
                      </p>
                      <ReviewForm submissionId={s.id} feedback={s.feedback} reviewed={s.status === "REVIEWED"} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Section>
      </div>
    </>
  );
}

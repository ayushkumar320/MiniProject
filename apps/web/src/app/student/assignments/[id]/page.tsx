import { notFound } from "next/navigation";
import { Download, Paperclip } from "lucide-react";
import { prisma } from "@stc/db";
import { SubmitForm } from "@/components/student/submit-form";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { StatusBadge } from "@/components/shared/status-badge";
import { requireStudent } from "@/lib/auth/session";
import { fmtDateTime } from "@/lib/format";
import { ACCEPT_ATTR } from "@/lib/storage";

export default async function AssignmentDetail({ params }: PageProps<"/student/assignments/[id]">) {
  const me = await requireStudent();
  const { id } = await params;
  const a = await prisma.assignment.findUnique({
    where: { id },
    include: { subject: true, attachment: true, createdBy: { include: { user: { select: { name: true } } } },
      submissions: { where: { studentId: me.studentId }, include: { file: true, reviewedBy: { select: { name: true } } } } },
  });
  if (!a || a.classId !== me.classId) notFound();
  const sub = a.submissions[0];
  const past = a.dueAt < new Date();
  return (
    <>
      <PageHeader title={a.title} description={`${a.subject.code} ${a.subject.name} · ${a.createdBy.user.name}`} back={{ href: "/student/assignments", label: "Assignments" }} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Section title="Instructions">
          <p className="text-sm whitespace-pre-line">{a.description}</p>
          {a.attachment && (
            <a href={`/api/files/${a.attachment.id}`} className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
              <Paperclip className="size-4" aria-hidden="true" /> {a.attachment.originalName}
            </a>
          )}
        </Section>
        <Section title="Your submission">
          <dl className="mb-4 grid grid-cols-[6rem_1fr] gap-2 text-sm">
            <dt className="text-muted-foreground">Due</dt><dd className={past ? "text-destructive" : ""}>{fmtDateTime(a.dueAt)}{past && " (passed)"}</dd>
            <dt className="text-muted-foreground">Status</dt>
            <dd><StatusBadge status={sub ? sub.status : "NOT_SUBMITTED"} label={sub ? undefined : past ? "Missing" : "Not submitted"} /></dd>
            {sub && (<>
              <dt className="text-muted-foreground">Submitted</dt><dd>{fmtDateTime(sub.submittedAt)}{sub.isLate && " (late)"}</dd>
              <dt className="text-muted-foreground">File</dt>
              <dd><a href={`/api/files/${sub.file.id}`} className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><Download className="size-3.5" aria-hidden="true" />{sub.file.originalName}</a></dd>
            </>)}
          </dl>
          {sub?.status === "REVIEWED" ? (
            <div className="rounded-xl bg-accent p-3 text-sm">
              <p className="font-medium text-accent-foreground">Feedback from {sub.reviewedBy?.name ?? "your teacher"}</p>
              <p className="mt-1">{sub.feedback || "Reviewed — no written feedback."}</p>
            </div>
          ) : (
            <>
              {past && !sub && <p className="mb-3 text-sm text-muted-foreground">The deadline has passed. You can still submit; it will be marked late.</p>}
              <SubmitForm assignmentId={a.id} accept={ACCEPT_ATTR} resubmit={!!sub} />
            </>
          )}
        </Section>
      </div>
    </>
  );
}

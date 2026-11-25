import { ClipboardList } from "lucide-react";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { requireStudent } from "@/lib/auth/session";
import { fmtDateTime } from "@/lib/format";
import { studentAssignments, submissionStatus } from "@/services/student.service";

export default async function MyAssignments() {
  const me = await requireStudent();
  const items = await studentAssignments(me.studentId, me.classId);
  const now = new Date();
  return (
    <>
      <PageHeader title="Assignments" description="Open an assignment to read instructions and submit your file." />
      <DataTable
        caption="Assignments"
        columns={[{ key: "t", header: "Assignment" }, { key: "s", header: "Subject" }, { key: "d", header: "Due" }, { key: "st", header: "Status" }]}
        rows={items.map((a) => {
          const st = submissionStatus(a);
          return {
            id: a.id, href: `/student/assignments/${a.id}`,
            cells: {
              t: a.title, s: a.subject.code,
              d: <span className={a.dueAt < now ? "text-muted-foreground" : "font-medium"}>{fmtDateTime(a.dueAt)}</span>,
              st: <StatusBadge status={st} label={st === "NOT_SUBMITTED" ? (a.dueAt < now ? "Missing" : "Not submitted") : undefined} />,
            },
          };
        })}
        empty={<EmptyState icon={ClipboardList} title="No assignments yet" />}
      />
    </>
  );
}

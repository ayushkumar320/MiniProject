import Link from "next/link";
import { ClipboardList, Plus } from "lucide-react";
import { prisma } from "@stc/db";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterBar } from "@/components/shared/filter-bar";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { requireTeacher } from "@/lib/auth/session";
import { fmtDateTime } from "@/lib/format";
import { teachingAssignmentsFor } from "@/services/access";

export default async function Assignments({ searchParams }: PageProps<"/teacher/assignments">) {
  const me = await requireTeacher();
  const sp = await searchParams;
  const tas = await teachingAssignmentsFor(me.teacherId);
  const ta = tas.find((t) => t.id === sp.ta);
  const pairs = (ta ? [ta] : tas).map((t) => ({ classId: t.classId, subjectId: t.subjectId }));
  const items = pairs.length
    ? await prisma.assignment.findMany({
        where: { OR: pairs },
        include: { class: { include: { _count: { select: { students: true } } } }, subject: true, submissions: { select: { status: true } } },
        orderBy: { dueAt: "desc" },
      })
    : [];
  return (
    <>
      <PageHeader title="Assignments" description="Publish work and review submissions."
        actions={<Link href="/teacher/assignments/new" className={buttonVariants({ size: "lg" })}><Plus /> New assignment</Link>} />
      <FilterBar fields={[{ type: "select", name: "ta", label: "Class & subject", value: ta?.id, allLabel: "All my classes",
        options: tas.map((t) => ({ value: t.id, label: `${t.class.name} ${t.class.section} · ${t.subject.code}` })) }]} />
      <DataTable
        caption="Assignments"
        columns={[
          { key: "title", header: "Assignment" }, { key: "class", header: "Class" }, { key: "due", header: "Due" },
          { key: "sub", header: "Submitted", numeric: true }, { key: "rev", header: "To review", numeric: true },
        ]}
        rows={items.map((a) => ({
          id: a.id, href: `/teacher/assignments/${a.id}`,
          cells: {
            title: a.title, class: `${a.class.name} ${a.class.section} · ${a.subject.code}`,
            due: <span className={a.dueAt < new Date() ? "text-muted-foreground" : ""}>{fmtDateTime(a.dueAt)}</span>,
            sub: `${a.submissions.length}/${a.class._count.students}`,
            rev: a.submissions.filter((s) => s.status !== "REVIEWED").length,
          },
        }))}
        empty={<EmptyState icon={ClipboardList} title="No assignments yet" />}
      />
    </>
  );
}

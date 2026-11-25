import { prisma } from "@stc/db";
import { FlagList } from "@/components/progress/flag-list";
import { RunEvaluationButton } from "@/components/progress/progress-forms";
import { FilterBar } from "@/components/shared/filter-bar";
import { PageHeader } from "@/components/shared/page-header";
import { requireTeacher } from "@/lib/auth/session";
import { titleCase } from "@/lib/format";
import { teachingAssignmentsFor } from "@/services/access";

export default async function TeacherProgress({ searchParams }: PageProps<"/teacher/progress">) {
  const me = await requireTeacher();
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "";
  const tas = await teachingAssignmentsFor(me.teacherId);
  const classIds = [...new Set(tas.map((t) => t.classId))];
  const classId = typeof sp.classId === "string" && classIds.includes(sp.classId) ? sp.classId : undefined;
  const flags = await prisma.progressFlag.findMany({
    where: {
      student: { classId: classId ?? { in: classIds }, user: { isActive: true } },
      status: status ? (status as "OPEN") : { in: ["OPEN", "IN_REVIEW"] },
    },
    include: { rule: true, student: { include: { user: true, class: true } }, _count: { select: { interventions: true } } },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
  });
  const classes = [...new Map(tas.map((t) => [t.classId, { value: t.classId, label: `${t.class.name} · ${t.class.section}` }])).values()];
  return (
    <>
      <PageHeader title="Student progress" description="Warnings suggest who may need support — review each one and record what you do." actions={<RunEvaluationButton scope="teacher" />} />
      <FilterBar fields={[
        { type: "select", name: "status", label: "Status", value: status, allLabel: "Open & in review",
          options: ["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED"].map((s) => ({ value: s, label: titleCase(s) })) },
        { type: "select", name: "classId", label: "Class", value: classId, options: classes, allLabel: "All my classes" },
      ]} />
      <FlagList flags={flags} basePath="/teacher/progress" />
    </>
  );
}

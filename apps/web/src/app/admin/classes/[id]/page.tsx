import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { prisma } from "@stc/db";
import { deleteClass, removeTeachingAssignment } from "@/actions/admin";
import { AssignTeacherForm, ClassForm } from "@/components/admin/forms";
import { ConfirmAction } from "@/components/shared/confirm-action";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";

export default async function ClassDetail({ params }: PageProps<"/admin/classes/[id]">) {
  const admin = await requireRole("ADMIN");
  const { id } = await params;
  const cls = await prisma.class.findFirst({
    where: { id, institutionId: admin.institutionId },
    include: {
      students: { include: { user: true }, orderBy: { rollNumber: "asc" } },
      teachingAssignments: { include: { subject: true, teacher: { include: { user: true } } }, orderBy: { subject: { code: "asc" } } },
    },
  });
  if (!cls) notFound();
  const [subjects, teachers] = await Promise.all([
    prisma.subject.findMany({ where: { institutionId: admin.institutionId }, orderBy: { code: "asc" } }),
    prisma.teacherProfile.findMany({ where: { user: { institutionId: admin.institutionId, isActive: true } }, include: { user: true }, orderBy: { user: { name: "asc" } } }),
  ]);

  return (
    <>
      <PageHeader
        title={`${cls.name} · ${cls.section}`}
        description={`Academic year ${cls.academicYear} · ${cls.students.length} students`}
        back={{ href: "/admin/classes", label: "Classes" }}
        actions={
          <ConfirmAction
            action={deleteClass.bind(null, cls.id)} destructive label="Delete class" redirectTo="/admin/classes"
            title="Delete this class?" confirmLabel="Delete" success="Class deleted"
            description="Only empty classes with no academic records can be deleted. This can't be undone."
          />
        }
      />
      <div className="space-y-4">
        <Section title="Class details"><ClassForm id={cls.id} defaults={{ name: cls.name, section: cls.section, academicYear: cls.academicYear }} /></Section>

        <Section title="Subjects & teachers" description="One teacher per subject. Assigning an already-assigned subject reassigns it.">
          <AssignTeacherForm
            classId={cls.id}
            subjects={subjects.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` }))}
            teachers={teachers.map((t) => ({ value: t.id, label: `${t.user.name} (${t.department})` }))}
          />
          <ul className="mt-4 divide-y rounded-xl border">
            {cls.teachingAssignments.length === 0 && <li className="p-4 text-sm text-muted-foreground">No subjects assigned yet.</li>}
            {cls.teachingAssignments.map((ta) => (
              <li key={ta.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <div className="text-sm">
                  <p className="font-medium">{ta.subject.code} — {ta.subject.name}</p>
                  <p className="text-muted-foreground">{ta.teacher.user.name}</p>
                </div>
                <ConfirmAction
                  action={removeTeachingAssignment.bind(null, ta.id)} variant="ghost" label="Remove"
                  title="Remove this teaching assignment?" confirmLabel="Remove" success="Removed" destructive
                  description={`${ta.teacher.user.name} will no longer manage ${ta.subject.name} for this class. Existing records are kept.`}
                />
              </li>
            ))}
          </ul>
        </Section>

        <Section
          title="Enrolled students"
          actions={<Link href="/admin/students/new" className={buttonVariants({ variant: "outline", size: "sm" })}><Plus /> Add student</Link>}
        >
          <DataTable
            caption="Enrolled students"
            columns={[{ key: "name", header: "Name" }, { key: "roll", header: "Roll no." }, { key: "id", header: "Student ID" }, { key: "email", header: "Email" }]}
            rows={cls.students.map((s) => ({
              id: s.id, href: `/admin/students/${s.userId}`,
              cells: { name: s.user.name, roll: s.rollNumber, id: s.studentCode, email: s.user.email },
            }))}
            empty={<EmptyState title="No students enrolled" description="Choose this class on a student's page to enrol them." />}
          />
        </Section>
      </div>
    </>
  );
}

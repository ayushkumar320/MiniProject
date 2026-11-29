import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@stc/db";
import { TeacherForm } from "@/components/admin/forms";
import { UserAdminActions } from "@/components/admin/user-actions";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { StatusBadge } from "@/components/shared/status-badge";
import { requireRole } from "@/lib/auth/session";

export default async function EditTeacher({ params }: PageProps<"/admin/teachers/[id]">) {
  const admin = await requireRole("ADMIN");
  const { id } = await params;
  const user = await prisma.user.findFirst({
    where: { id, institutionId: admin.institutionId, role: "TEACHER" },
    include: { teacherProfile: { include: { teachingAssignments: { include: { class: true, subject: true } } } } },
  });
  if (!user?.teacherProfile) notFound();
  const p = user.teacherProfile;
  return (
    <>
      <PageHeader
        title={user.name}
        description={<span className="inline-flex items-center gap-2">{p.employeeCode} · {p.designation} <StatusBadge status={user.isActive ? "ACTIVE" : "INACTIVE"} label={user.isActive ? "Active" : "Deactivated"} /></span>}
        back={{ href: "/admin/teachers", label: "Teachers" }}
        actions={<UserAdminActions userId={user.id} isActive={user.isActive} name={user.name} />}
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Section title="Details">
          <TeacherForm
            userId={user.id}
            defaults={{ name: user.name, email: user.email, employeeCode: p.employeeCode, department: p.department, designation: p.designation, phone: p.phone ?? "" }}
          />
        </Section>
        <Section title="Teaching" description="Assign classes from a class page.">
          {p.teachingAssignments.length === 0 ? (
            <p className="text-sm text-muted-foreground">Not assigned to any class yet.</p>
          ) : (
            <ul className="space-y-2">
              {p.teachingAssignments.map((ta) => (
                <li key={ta.id} className="rounded-xl border p-3 text-sm">
                  <Link href={`/admin/classes/${ta.classId}`} className="font-medium hover:underline">{ta.class.name} · {ta.class.section}</Link>
                  <p className="text-muted-foreground">{ta.subject.code} — {ta.subject.name}</p>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}

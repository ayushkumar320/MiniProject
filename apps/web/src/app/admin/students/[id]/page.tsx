import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@stc/db";
import { StudentForm } from "@/components/admin/forms";
import { UserAdminActions } from "@/components/admin/user-actions";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { StatusBadge } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { toIsoDay } from "@/lib/format";

export default async function EditStudent({ params }: PageProps<"/admin/students/[id]">) {
  const admin = await requireRole("ADMIN");
  const { id } = await params;
  const user = await prisma.user.findFirst({
    where: { id, institutionId: admin.institutionId, role: "STUDENT" },
    include: { studentProfile: true },
  });
  if (!user?.studentProfile) notFound();
  const p = user.studentProfile;
  const classes = await prisma.class.findMany({ where: { institutionId: admin.institutionId }, orderBy: [{ name: "asc" }, { section: "asc" }] });
  return (
    <>
      <PageHeader
        title={user.name}
        description={<span className="inline-flex items-center gap-2">{p.studentCode} <StatusBadge status={user.isActive ? "ACTIVE" : "INACTIVE"} label={user.isActive ? "Active" : "Deactivated"} /></span>}
        back={{ href: "/admin/students", label: "Students" }}
        actions={
          <>
            <Link href={`/admin/progress/${p.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>View progress</Link>
            <UserAdminActions userId={user.id} isActive={user.isActive} name={user.name} />
          </>
        }
      />
      <Section title="Details">
        <StudentForm
          userId={user.id}
          classes={classes.map((c) => ({ value: c.id, label: `${c.name} · ${c.section} (${c.academicYear})` }))}
          defaults={{
            name: user.name, email: user.email, studentCode: p.studentCode, classId: p.classId ?? "",
            rollNumber: p.rollNumber ?? "", dateOfBirth: p.dateOfBirth ? toIsoDay(p.dateOfBirth) : "", phone: p.phone ?? "",
          }}
        />
      </Section>
    </>
  );
}

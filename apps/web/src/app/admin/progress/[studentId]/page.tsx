import { notFound } from "next/navigation";
import { prisma } from "@stc/db";
import { StudentProgress } from "@/components/progress/student-progress";
import { PageHeader } from "@/components/shared/page-header";
import { requireRole } from "@/lib/auth/session";

export default async function Page({ params }: PageProps<"/admin/progress/[studentId]">) {
  const admin = await requireRole("ADMIN");
  const { studentId } = await params;
  const s = await prisma.studentProfile.findFirst({ where: { id: studentId, user: { institutionId: admin.institutionId } }, include: { user: true } });
  if (!s) notFound();
  return (
    <>
      <PageHeader title={s.user.name} description="Academic progress" back={{ href: "/admin/progress", label: "Progress monitoring" }} />
      <StudentProgress studentId={s.id} />
    </>
  );
}

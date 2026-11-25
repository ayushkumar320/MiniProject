import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@stc/db";
import { StudentProgress } from "@/components/progress/student-progress";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { requireTeacher } from "@/lib/auth/session";

export default async function Page({ params }: PageProps<"/teacher/progress/[studentId]">) {
  const me = await requireTeacher();
  const { studentId } = await params;
  const s = await prisma.studentProfile.findFirst({
    where: { id: studentId, class: { teachingAssignments: { some: { teacherId: me.teacherId } } } },
    include: { user: true },
  });
  if (!s) notFound();
  return (
    <>
      <PageHeader title={s.user.name} description="Academic progress" back={{ href: "/teacher/progress", label: "Student progress" }}
        actions={<Link href="/teacher/messages" className={buttonVariants({ variant: "outline", size: "lg" })}>Message student</Link>} />
      <StudentProgress studentId={s.id} />
    </>
  );
}

import Link from "next/link";
import { School } from "lucide-react";
import { prisma } from "@stc/db";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { requireTeacher } from "@/lib/auth/session";
import { teachingAssignmentsFor } from "@/services/access";

export default async function MyClasses() {
  const me = await requireTeacher();
  const tas = await teachingAssignmentsFor(me.teacherId);
  const counts = await prisma.studentProfile.groupBy({
    by: ["classId"], where: { classId: { in: tas.map((t) => t.classId) }, user: { isActive: true } }, _count: true,
  });
  return (
    <>
      <PageHeader title="My classes" description="Classes and subjects assigned to you." />
      {tas.length === 0 ? <EmptyState icon={School} title="No classes assigned" description="Your administrator assigns classes and subjects." /> : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tas.map((t) => (
            <li key={t.id}>
              <Link href={`/teacher/classes/${t.id}`} className="block rounded-2xl border bg-card p-5 shadow-xs hover:border-primary/40">
                <p className="text-xs font-medium text-primary">{t.subject.code}</p>
                <p className="mt-1 font-semibold">{t.subject.name}</p>
                <p className="mt-3 text-sm text-muted-foreground">{t.class.name} · Section {t.class.section}</p>
                <p className="text-sm text-muted-foreground">{counts.find((c) => c.classId === t.classId)?._count ?? 0} students · {t.class.academicYear}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

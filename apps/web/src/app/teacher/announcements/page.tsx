import { prisma } from "@stc/db";
import { AnnouncementList } from "@/components/communication/announcement-list";
import { AnnouncementForm } from "@/components/communication/forms";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { requireTeacher } from "@/lib/auth/session";
import { teachingAssignmentsFor } from "@/services/access";

export default async function TeacherAnnouncements() {
  const me = await requireTeacher();
  const tas = await teachingAssignmentsFor(me.teacherId);
  const items = await prisma.announcement.findMany({
    where: { OR: [{ authorId: me.id }, { classId: null, author: { institutionId: me.institutionId } }] },
    include: { author: { select: { name: true } }, class: true, subject: true },
    orderBy: { createdAt: "desc" }, take: 50,
  });
  return (
    <>
      <PageHeader title="Announcements" description="Notices reach every student in the chosen class." />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Section title="New announcement">
          <AnnouncementForm classes={tas.map((t) => ({ value: t.id, label: `${t.class.name} ${t.class.section} · ${t.subject.code}` }))} />
        </Section>
        <AnnouncementList items={items} canDeleteFor={me.id} />
      </div>
    </>
  );
}

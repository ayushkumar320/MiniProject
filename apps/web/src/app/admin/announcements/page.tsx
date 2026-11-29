import { prisma } from "@stc/db";
import { AnnouncementList } from "@/components/communication/announcement-list";
import { AnnouncementForm } from "@/components/communication/forms";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { requireRole } from "@/lib/auth/session";

export default async function AdminAnnouncements() {
  const admin = await requireRole("ADMIN");
  const items = await prisma.announcement.findMany({
    where: { author: { institutionId: admin.institutionId } },
    include: { author: { select: { name: true } }, class: true, subject: true },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return (
    <>
      <PageHeader title="Announcements" description="Institution-wide notices go to every teacher and student." />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Section title="New institution-wide notice"><AnnouncementForm /></Section>
        <AnnouncementList items={items} canDeleteFor="all" />
      </div>
    </>
  );
}

import { AnnouncementList } from "@/components/communication/announcement-list";
import { PageHeader } from "@/components/shared/page-header";
import { requireStudent } from "@/lib/auth/session";
import { studentAnnouncements } from "@/services/student.service";

export default async function StudentAnnouncements() {
  const me = await requireStudent();
  return (
    <>
      <PageHeader title="Announcements" description="Notices for your class and the institution." />
      <AnnouncementList items={await studentAnnouncements(me.classId, me.institutionId)} />
    </>
  );
}

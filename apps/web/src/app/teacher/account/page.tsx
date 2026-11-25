import { prisma } from "@stc/db";
import { AccountPage } from "@/components/shared/account-page";
import { requireTeacher } from "@/lib/auth/session";

export default async function Page() {
  const user = await requireTeacher();
  const p = await prisma.teacherProfile.findUniqueOrThrow({ where: { id: user.teacherId } });
  return (
    <AccountPage user={user}>
      <dt className="text-muted-foreground">Teacher ID</dt><dd>{p.employeeCode}</dd>
      <dt className="text-muted-foreground">Department</dt><dd>{p.department}</dd>
      <dt className="text-muted-foreground">Designation</dt><dd>{p.designation}</dd>
      {p.phone && (<><dt className="text-muted-foreground">Phone</dt><dd>{p.phone}</dd></>)}
    </AccountPage>
  );
}

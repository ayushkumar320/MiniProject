import { prisma } from "@stc/db";
import { AccountPage } from "@/components/shared/account-page";
import { requireStudent } from "@/lib/auth/session";
import { fmtDay } from "@/lib/format";

export default async function Page() {
  const user = await requireStudent();
  const p = await prisma.studentProfile.findUniqueOrThrow({ where: { id: user.studentId }, include: { class: true } });
  return (
    <AccountPage user={user}>
      <dt className="text-muted-foreground">Student ID</dt><dd>{p.studentCode}</dd>
      <dt className="text-muted-foreground">Class</dt><dd>{p.class ? `${p.class.name} · ${p.class.section} (${p.class.academicYear})` : "Not enrolled"}</dd>
      <dt className="text-muted-foreground">Roll number</dt><dd>{p.rollNumber ?? "—"}</dd>
      {p.dateOfBirth && (<><dt className="text-muted-foreground">Date of birth</dt><dd>{fmtDay(p.dateOfBirth)}</dd></>)}
      {p.phone && (<><dt className="text-muted-foreground">Phone</dt><dd>{p.phone}</dd></>)}
    </AccountPage>
  );
}

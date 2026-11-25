import { prisma } from "@stc/db";
import { SettingsForm } from "@/components/admin/forms";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { requireRole } from "@/lib/auth/session";

const order = ["LOW_ATTENDANCE", "LOW_AVERAGE_MARKS", "MISSING_ASSIGNMENTS", "DECLINING_PERFORMANCE"];

export default async function Settings() {
  const admin = await requireRole("ADMIN");
  const inst = await prisma.institution.findUniqueOrThrow({ where: { id: admin.institutionId }, include: { warningRules: true } });
  const rules = inst.warningRules
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
    .map((r) => ({ id: r.id, kind: r.kind, threshold: Number(r.threshold), isEnabled: r.isEnabled }));
  return (
    <>
      <PageHeader title="Settings" description="Institution-wide policies. Changes are recorded in the audit log." />
      <Section>
        <SettingsForm defaults={{ name: inst.name, lowAttendanceThreshold: inst.lowAttendanceThreshold, lateCountsAsPresent: inst.lateCountsAsPresent, rules }} />
      </Section>
    </>
  );
}

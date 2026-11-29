import "server-only";
import { prisma, type Prisma } from "@stc/db";
import { publish } from "@/lib/realtime";

export function audit(
  actorId: string,
  action: string,
  entity: string,
  entityId: string,
  before?: Prisma.InputJsonValue,
  after?: Prisma.InputJsonValue,
  tx: Pick<typeof prisma, "auditLog"> = prisma,
) {
  return tx.auditLog.create({ data: { actorId, action, entity, entityId, before, after } });
}

export async function notify(userIds: string[], title: string, body: string, link?: string) {
  if (userIds.length === 0) return;
  await prisma.notification.createMany({ data: userIds.map((userId) => ({ userId, title, body, link })) });
  publish(userIds, { type: "refresh", title, body, link });
}

export async function studentUserIdsInClass(classId: string) {
  const rows = await prisma.studentProfile.findMany({
    where: { classId, user: { isActive: true } },
    select: { userId: true },
  });
  return rows.map((r) => r.userId);
}

import "server-only";
import { prisma, type Prisma } from "@stc/db";

export function audit(
  actorId: string,
  action: string,
  entity: string,
  entityId: string,
  before?: Prisma.InputJsonValue,
  after?: Prisma.InputJsonValue,
  tx: Prisma.TransactionClient = prisma,
) {
  return tx.auditLog.create({ data: { actorId, action, entity, entityId, before, after } });
}

export function notify(userIds: string[], title: string, body: string, link?: string) {
  if (userIds.length === 0) return Promise.resolve();
  return prisma.notification.createMany({ data: userIds.map((userId) => ({ userId, title, body, link })) });
}

export async function studentUserIdsInClass(classId: string) {
  const rows = await prisma.studentProfile.findMany({
    where: { classId, user: { isActive: true } },
    select: { userId: true },
  });
  return rows.map((r) => r.userId);
}

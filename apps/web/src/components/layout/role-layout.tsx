import { cookies } from "next/headers";
import { formatDistanceToNow } from "date-fns";
import { prisma } from "@stc/db";
import type { CurrentUser } from "@/lib/auth/session";
import { AppShell } from "./app-shell";

export async function RoleLayout({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  const notifications = await prisma.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 8,
  });
  const initialCollapsed = (await cookies()).get("stc_sidebar")?.value === "collapsed";
  return (
    <AppShell
      initialCollapsed={initialCollapsed}
      role={user.role}
      user={{ name: user.name, email: user.email }}
      notifications={notifications.map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        link: n.link,
        read: !!n.readAt,
        createdAt: formatDistanceToNow(n.createdAt, { addSuffix: true }),
      }))}
    >
      {children}
    </AppShell>
  );
}

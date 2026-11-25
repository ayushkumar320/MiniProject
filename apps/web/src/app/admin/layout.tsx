import { RoleLayout } from "@/components/layout/role-layout";
import { requireRole } from "@/lib/auth/session";

export default async function Layout({ children }: LayoutProps<"/admin">) {
  const user = await requireRole("ADMIN");
  return <RoleLayout user={user}>{children}</RoleLayout>;
}

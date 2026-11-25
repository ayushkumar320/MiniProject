import { RoleLayout } from "@/components/layout/role-layout";
import { requireRole } from "@/lib/auth/session";

export default async function Layout({ children }: LayoutProps<"/teacher">) {
  const user = await requireRole("TEACHER");
  return <RoleLayout user={user}>{children}</RoleLayout>;
}

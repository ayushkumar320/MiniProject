import { RoleLayout } from "@/components/layout/role-layout";
import { requireRole } from "@/lib/auth/session";

export default async function Layout({ children }: LayoutProps<"/student">) {
  const user = await requireRole("STUDENT");
  return <RoleLayout user={user}>{children}</RoleLayout>;
}

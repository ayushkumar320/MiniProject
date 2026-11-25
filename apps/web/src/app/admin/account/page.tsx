import { AccountPage } from "@/components/shared/account-page";
import { requireRole } from "@/lib/auth/session";

export default async function Page() {
  return <AccountPage user={await requireRole("ADMIN")} />;
}

import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import type { CurrentUser } from "@/lib/auth/session";

export function AccountPage({ user, children }: { user: CurrentUser; children?: React.ReactNode }) {
  return (
    <>
      <PageHeader title={user.role === "STUDENT" ? "Profile" : "Account"} description="Your details and password." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Details">
          <dl className="grid gap-3 text-sm sm:grid-cols-[10rem_1fr]">
            <dt className="text-muted-foreground">Name</dt><dd className="font-medium">{user.name}</dd>
            <dt className="text-muted-foreground">Email</dt><dd>{user.email}</dd>
            <dt className="text-muted-foreground">Role</dt><dd className="capitalize">{user.role.toLowerCase()}</dd>
            {children}
          </dl>
          <p className="mt-4 text-xs text-muted-foreground">To change your name or email, contact your administrator.</p>
        </Section>
        <Section title="Change password">
          <ChangePasswordForm />
        </Section>
      </div>
    </>
  );
}

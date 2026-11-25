"use client";
import { useTransition } from "react";
import { toast } from "sonner";
import { resetPassword, setUserActive } from "@/actions/admin";
import { ConfirmAction } from "@/components/shared/confirm-action";
import { Button } from "@/components/ui/button";

export function UserAdminActions({ userId, isActive, name }: { userId: string; isActive: boolean; name: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="outline" size="sm" disabled={pending}
        onClick={() => start(async () => {
          const r = await resetPassword(userId);
          if (!r.ok) return void toast.error(r.error);
          toast.success("Password reset", { description: `Temporary password: ${r.data!.password}`, duration: Infinity });
        })}
      >
        Reset password
      </Button>
      {isActive ? (
        <ConfirmAction
          action={setUserActive.bind(null, userId, false)} destructive label="Deactivate"
          title={`Deactivate ${name}?`} confirmLabel="Deactivate" success="Account deactivated"
          description="They will be signed out and can't sign in until reactivated. Their academic records are kept."
        />
      ) : (
        <ConfirmAction
          action={setUserActive.bind(null, userId, true)} label="Reactivate"
          title={`Reactivate ${name}?`} confirmLabel="Reactivate" success="Account reactivated"
          description="They will be able to sign in again."
        />
      )}
    </div>
  );
}

"use client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { changePasswordSchema } from "@stc/core";
import { changePassword } from "@/actions/auth";
import { applyServerErrors, TextField } from "@/components/forms/field";
import { Button } from "@/components/ui/button";

export function ChangePasswordForm() {
  const form = useForm({ resolver: zodResolver(changePasswordSchema), defaultValues: { currentPassword: "", newPassword: "" } });
  const onSubmit = form.handleSubmit(async (v) => {
    const r = await changePassword(v);
    if (!r.ok) {
      toast.error(r.error);
      return applyServerErrors(form, r.fieldErrors);
    }
    toast.success("Password updated");
    form.reset();
  });
  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-md gap-4">
      {/* Hidden username helps password managers associate the new password. */}
      <input type="text" name="username" autoComplete="username" hidden readOnly />
      <TextField form={form} name="currentPassword" label="Current password" type="password" autoComplete="current-password" />
      <TextField form={form} name="newPassword" label="New password" type="password" autoComplete="new-password" hint="At least 8 characters with a letter and a number." />
      <Button type="submit" className="h-10 w-fit" disabled={form.formState.isSubmitting}>Update password</Button>
    </form>
  );
}

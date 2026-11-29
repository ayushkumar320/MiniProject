"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { signupSchema } from "@stc/core";
import { signup } from "@/actions/auth";
import { applyServerErrors, SelectField, TextField } from "@/components/forms/field";
import { Button } from "@/components/ui/button";

export function SignupForm() {
  const form = useForm({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: "", email: "", password: "", role: "STUDENT" as const },
  });
  const [error, setError] = useState<string>();
  const { isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setError(undefined);
    const r = await signup(values); // redirects on success
    if (r && !r.ok) {
      setError(r.error);
      applyServerErrors(form, r.fieldErrors);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
      {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
      <TextField form={form} name="name" label="Full name" autoComplete="name" required />
      <TextField form={form} name="email" label="Email" type="email" autoComplete="email" spellCheck={false} required />
      <TextField
        form={form} name="password" label="Password" type="password" autoComplete="new-password" required
        hint="At least 8 characters, with a letter and a number."
      />
      <SelectField
        form={form} name="role" label="I am a"
        options={[{ value: "STUDENT", label: "Student" }, { value: "TEACHER", label: "Teacher" }]}
      />
      <Button type="submit" className="h-11 w-full text-base" disabled={isSubmitting}>
        {isSubmitting ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}

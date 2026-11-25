"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff } from "lucide-react";
import { loginSchema } from "@stc/core";
import { login } from "@/actions/auth";
import { applyServerErrors } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function LoginForm({ next }: { next?: string }) {
  const form = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  const [error, setError] = useState<string>();
  const [show, setShow] = useState(false);
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setError(undefined);
    const r = await login(values, next); // redirects on success
    if (r && !r.ok) {
      setError(r.error);
      applyServerErrors(form, r.fieldErrors);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
      {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
      <div className="space-y-1.5">
        <label htmlFor="email" className="text-sm font-medium">Email</label>
        <Input
          id="email" type="email" autoComplete="username" spellCheck={false} enterKeyHint="next" required
          className="h-11" aria-invalid={!!errors.email} aria-describedby={errors.email ? "email-error" : undefined}
          {...form.register("email")}
        />
        {errors.email && <p id="email-error" className="text-xs font-medium text-destructive">{errors.email.message}</p>}
      </div>
      <div className="space-y-1.5">
        <label htmlFor="current-password" className="text-sm font-medium">Password</label>
        <div className="relative">
          <Input
            id="current-password" type={show ? "text" : "password"} autoComplete="current-password" enterKeyHint="done" required
            className="h-11 pr-11" aria-invalid={!!errors.password} aria-describedby={errors.password ? "password-error" : undefined}
            {...form.register("password")}
          />
          <button
            type="button" onClick={() => setShow((s) => !s)}
            className="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:text-foreground"
            aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}
          >
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        {errors.password && <p id="password-error" className="text-xs font-medium text-destructive">{errors.password.message}</p>}
      </div>
      <Button type="submit" className="h-11 w-full text-base" disabled={isSubmitting}>
        {isSubmitting ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

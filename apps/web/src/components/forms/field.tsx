"use client";
import { useId } from "react";
import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "./native-select";
import { cn } from "@/lib/utils";

type Base<T extends FieldValues> = {
  form: UseFormReturn<T>;
  name: Path<T>;
  label: string;
  hint?: string;
  className?: string;
};

function Wrapper({ id, label, hint, error, className, children }: { id: string; label: string; hint?: string; error?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-xs font-medium text-destructive">{error}</p>}
    </div>
  );
}

export function TextField<T extends FieldValues>({
  form, name, label, hint, className, ...input
}: Base<T> & Omit<React.ComponentProps<"input">, "name" | "form">) {
  const id = useId();
  const error = form.formState.errors[name]?.message as string | undefined;
  return (
    <Wrapper id={id} label={label} hint={hint} error={error} className={className}>
      <Input
        id={id}
        className="h-10"
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        {...input}
        {...form.register(name)}
      />
    </Wrapper>
  );
}

export function TextAreaField<T extends FieldValues>({
  form, name, label, hint, className, ...input
}: Base<T> & Omit<React.ComponentProps<"textarea">, "name" | "form">) {
  const id = useId();
  const error = form.formState.errors[name]?.message as string | undefined;
  return (
    <Wrapper id={id} label={label} hint={hint} error={error} className={className}>
      <Textarea id={id} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} {...input} {...form.register(name)} />
    </Wrapper>
  );
}

export function SelectField<T extends FieldValues>({
  form, name, label, hint, className, options, placeholder,
}: Base<T> & { options: { value: string; label: string }[]; placeholder?: string }) {
  const id = useId();
  const error = form.formState.errors[name]?.message as string | undefined;
  return (
    <Wrapper id={id} label={label} hint={hint} error={error} className={className}>
      <NativeSelect id={id} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} {...form.register(name)}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </NativeSelect>
    </Wrapper>
  );
}

/** Push server-side field errors back into React Hook Form. */
export function applyServerErrors<T extends FieldValues>(form: UseFormReturn<T>, fieldErrors?: Record<string, string[]>) {
  for (const [k, msgs] of Object.entries(fieldErrors ?? {})) {
    if (msgs?.[0]) form.setError(k as Path<T>, { message: msgs[0] });
  }
}

"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { flagReviewSchema, interventionSchema, interventionTypes } from "@stc/core";
import { addIntervention, completeIntervention, reviewFlag, runTeacherEvaluation } from "@/actions/progress";
import { runInstitutionEvaluation } from "@/actions/admin";
import { applyServerErrors, SelectField, TextAreaField, TextField } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { titleCase } from "@/lib/format";

export function FlagReviewForm({ flagId, status, note }: { flagId: string; status: string; note: string | null }) {
  const router = useRouter();
  const form = useForm({
    resolver: zodResolver(flagReviewSchema),
    defaultValues: { flagId, status: status as "OPEN", reviewNote: note ?? "" },
  });
  const onSubmit = form.handleSubmit(async (v) => {
    const r = await reviewFlag(v);
    if (!r.ok) return void (toast.error(r.error), applyServerErrors(form, r.fieldErrors));
    toast.success("Review saved");
    router.refresh();
  });
  return (
    <form onSubmit={onSubmit} noValidate className="mt-3 grid gap-3 sm:grid-cols-[12rem_1fr_auto] sm:items-end">
      <SelectField form={form} name="status" label="Review status"
        options={["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED"].map((s) => ({ value: s, label: titleCase(s) }))} />
      <TextField form={form} name="reviewNote" label="Teacher note" placeholder="What did you find?" />
      <Button type="submit" variant="secondary" className="h-10" disabled={form.formState.isSubmitting}>Save review</Button>
    </form>
  );
}

export function InterventionForm({ studentId, flags }: { studentId: string; flags: { value: string; label: string }[] }) {
  const router = useRouter();
  const form = useForm({
    resolver: zodResolver(interventionSchema),
    defaultValues: { studentId, flagId: flags[0]?.value ?? "", type: "MEETING" as const, notes: "", followUpDate: "" },
  });
  const onSubmit = form.handleSubmit(async (v) => {
    const r = await addIntervention(v);
    if (!r.ok) return void (toast.error(r.error), applyServerErrors(form, r.fieldErrors));
    toast.success("Follow-up recorded");
    form.reset({ studentId, flagId: flags[0]?.value ?? "", type: "MEETING", notes: "", followUpDate: "" });
    router.refresh();
  });
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-3 sm:grid-cols-2">
      <SelectField form={form} name="type" label="Action" options={interventionTypes.map((t) => ({ value: t, label: titleCase(t) }))} />
      <SelectField form={form} name="flagId" label="Related warning" options={flags} placeholder="General (no specific warning)" />
      <TextAreaField form={form} name="notes" label="Notes" className="sm:col-span-2" rows={3} placeholder="What was discussed or agreed?" />
      <TextField form={form} name="followUpDate" label="Follow-up date (optional)" type="date" />
      <div className="flex items-end">
        <Button type="submit" className="h-10" disabled={form.formState.isSubmitting}>Record follow-up</Button>
      </div>
    </form>
  );
}

export function CompleteInterventionButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Button variant="outline" size="sm" disabled={pending}
      onClick={() => start(async () => {
        const r = await completeIntervention(id);
        if (!r.ok) return void toast.error(r.error);
        toast.success("Marked done");
        router.refresh();
      })}>
      Mark done
    </Button>
  );
}

export function RunEvaluationButton({ scope }: { scope: "teacher" | "admin" }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Button size="lg" disabled={pending}
      onClick={() => start(async () => {
        const r = scope === "admin" ? await runInstitutionEvaluation() : await runTeacherEvaluation();
        if (!r.ok) return void toast.error(r.error);
        toast.success(`Checked ${r.data!.evaluated} students`, { description: `${r.data!.created} new warning(s).` });
        router.refresh();
      })}>
      {pending ? "Checking…" : "Run warning rules now"}
    </Button>
  );
}

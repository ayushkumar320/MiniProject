"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { assessmentSchema, assessmentTypes, reviewSubmissionSchema } from "@stc/core";
import { createAssessment, createAssignment, reviewSubmission, updateAssessment } from "@/actions/teaching";
import { applyServerErrors, SelectField, TextField } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { titleCase } from "@/lib/format";

type Opt = { value: string; label: string };

export function AssessmentForm({ classes, today, edit }: {
  classes: Opt[]; today: string;
  edit?: { id: string; title: string; type: (typeof assessmentTypes)[number]; date: string; maxMarks: number };
}) {
  const router = useRouter();
  const form = useForm({
    resolver: zodResolver(assessmentSchema),
    defaultValues: edit
      ? { teachingAssignmentId: "existing", title: edit.title, type: edit.type, date: edit.date, maxMarks: edit.maxMarks }
      : { teachingAssignmentId: classes[0]?.value ?? "", title: "", type: "QUIZ" as const, date: today, maxMarks: 20 },
  });
  const onSubmit = form.handleSubmit(async (v) => {
    if (edit) {
      const r = await updateAssessment(edit.id, v);
      if (!r.ok) return void (toast.error(r.error), applyServerErrors(form, r.fieldErrors));
      toast.success("Assessment updated");
      return router.refresh();
    }
    const r = await createAssessment(v);
    if (!r.ok) return void (toast.error(r.error), applyServerErrors(form, r.fieldErrors));
    toast.success("Assessment created — now enter marks");
    router.push(`/teacher/assessments/${r.data!.id}`);
  });
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
      {!edit && <SelectField form={form} name="teachingAssignmentId" label="Class & subject" options={classes} className="sm:col-span-2" />}
      <TextField form={form} name="title" label="Title" placeholder="Unit Test 2" />
      <SelectField form={form} name="type" label="Type" options={assessmentTypes.map((t) => ({ value: t, label: titleCase(t) }))} />
      <TextField form={form} name="date" label="Date" type="date" />
      <TextField form={form} name="maxMarks" label="Maximum marks" type="number" inputMode="decimal" min={1} step="0.5" />
      <div className="sm:col-span-2">
        <Button type="submit" className="h-10" disabled={form.formState.isSubmitting}>{edit ? "Save details" : "Create & enter marks"}</Button>
      </div>
    </form>
  );
}

export function AssignmentForm({ classes, accept }: { classes: Opt[]; accept: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <form
      method="post"
      encType="multipart/form-data"
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const r = await createAssignment(fd); // redirects on success
          if (r && !r.ok) {
            setError(r.error);
            toast.error(r.error);
          }
        });
      }}
    >
      {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
      <label className="grid gap-1.5 text-sm font-medium">Class & subject
        <NativeSelect name="teachingAssignmentId" required defaultValue={classes[0]?.value}>
          {classes.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </NativeSelect>
      </label>
      <label className="grid gap-1.5 text-sm font-medium">Title<Input name="title" required maxLength={120} className="h-10" /></label>
      <label className="grid gap-1.5 text-sm font-medium">Instructions<Textarea name="description" required rows={5} maxLength={5000} /></label>
      <label className="grid gap-1.5 text-sm font-medium">Due date & time<Input name="dueAt" type="datetime-local" required className="h-10" /></label>
      <label className="grid gap-1.5 text-sm font-medium">Reference material (optional)
        <Input name="attachment" type="file" accept={accept} className="h-auto py-2" />
        <span className="text-xs font-normal text-muted-foreground">PDF, Word, PowerPoint, text, ZIP or image · max 10 MB</span>
      </label>
      <Button type="submit" className="h-10 w-fit" disabled={pending}>{pending ? "Publishing…" : "Publish assignment"}</Button>
    </form>
  );
}

export function ReviewForm({ submissionId, feedback, reviewed }: { submissionId: string; feedback: string | null; reviewed: boolean }) {
  const router = useRouter();
  const form = useForm({ resolver: zodResolver(reviewSubmissionSchema), defaultValues: { submissionId, feedback: feedback ?? "" } });
  const onSubmit = form.handleSubmit(async (v) => {
    const r = await reviewSubmission(v);
    if (!r.ok) return void toast.error(r.error);
    toast.success("Marked as reviewed");
    router.refresh();
  });
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-2 sm:flex-row sm:items-start">
      <label className="sr-only" htmlFor={`fb-${submissionId}`}>Feedback</label>
      <Textarea id={`fb-${submissionId}`} rows={2} placeholder="Feedback for the student" className="flex-1" {...form.register("feedback")} />
      <Button type="submit" variant={reviewed ? "outline" : "default"} className="h-10" disabled={form.formState.isSubmitting}>
        {reviewed ? "Update feedback" : "Mark reviewed"}
      </Button>
    </form>
  );
}

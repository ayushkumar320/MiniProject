"use client";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
  classSchema, settingsSchema, studentSchema, subjectSchema, teacherSchema, teachingAssignmentSchema,
  describeRule, ruleLabels, type RuleKind,
} from "@stc/core";
import {
  assignTeacher, createClass, createStudent, createSubject, createTeacher, updateClass, updateSettings,
  updateStudent, updateSubject, updateTeacher,
} from "@/actions/admin";
import { applyServerErrors, SelectField, TextField } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action";

type Opt = { value: string; label: string };

function showCreated(what: string, password?: string) {
  if (password)
    toast.success(`${what} created`, {
      description: `Temporary password: ${password} — share it securely; it won't be shown again.`,
      duration: Infinity,
    });
  else toast.success(`${what} created`);
}

async function handle<T>(r: ActionResult<T>, form: { setError: never } | object, ok: () => void) {
  if (!r.ok) {
    toast.error(r.error);
    applyServerErrors(form as never, r.fieldErrors);
    return;
  }
  ok();
}

export function StudentForm({ userId, classes, defaults }: { userId?: string; classes: Opt[]; defaults?: Record<string, string> }) {
  const router = useRouter();
  const form = useForm({
    resolver: zodResolver(studentSchema),
    defaultValues: { name: "", email: "", studentCode: "", classId: "", rollNumber: "", dateOfBirth: "", phone: "", password: "", ...defaults },
  });
  const onSubmit = form.handleSubmit(async (v) => {
    if (userId) {
      await handle(await updateStudent(userId, v), form, () => { toast.success("Student updated"); router.refresh(); });
    } else {
      const r = await createStudent(v);
      await handle(r, form, () => {
        showCreated("Student", r.ok ? r.data?.password : undefined);
        if (r.ok) router.push(`/admin/students/${r.data!.id}`);
      });
    }
  });
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
      <TextField form={form} name="name" label="Full name" autoComplete="off" />
      <TextField form={form} name="email" label="Email" type="email" autoComplete="off" spellCheck={false} />
      <TextField form={form} name="studentCode" label="Student ID" />
      <SelectField form={form} name="classId" label="Class" options={classes} placeholder="Not enrolled" />
      <TextField form={form} name="rollNumber" label="Roll number" hint="Unique within the class." />
      <TextField form={form} name="dateOfBirth" label="Date of birth (optional)" type="date" />
      <TextField form={form} name="phone" label="Phone (optional)" type="tel" autoComplete="off" />
      {!userId && (
        <TextField form={form} name="password" label="Initial password (optional)" type="password" autoComplete="new-password" hint="Leave blank to generate a temporary password." />
      )}
      <div className="sm:col-span-2">
        <Button type="submit" className="h-10" disabled={form.formState.isSubmitting}>{userId ? "Save changes" : "Create student"}</Button>
      </div>
    </form>
  );
}

export function TeacherForm({ userId, defaults }: { userId?: string; defaults?: Record<string, string> }) {
  const router = useRouter();
  const form = useForm({
    resolver: zodResolver(teacherSchema),
    defaultValues: { name: "", email: "", employeeCode: "", department: "", designation: "", phone: "", password: "", ...defaults },
  });
  const onSubmit = form.handleSubmit(async (v) => {
    if (userId) {
      await handle(await updateTeacher(userId, v), form, () => { toast.success("Teacher updated"); router.refresh(); });
    } else {
      const r = await createTeacher(v);
      await handle(r, form, () => {
        showCreated("Teacher", r.ok ? r.data?.password : undefined);
        if (r.ok) router.push(`/admin/teachers/${r.data!.id}`);
      });
    }
  });
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
      <TextField form={form} name="name" label="Full name" autoComplete="off" />
      <TextField form={form} name="email" label="Email" type="email" autoComplete="off" spellCheck={false} />
      <TextField form={form} name="employeeCode" label="Teacher ID" />
      <TextField form={form} name="department" label="Department" />
      <TextField form={form} name="designation" label="Designation" />
      <TextField form={form} name="phone" label="Phone (optional)" type="tel" autoComplete="off" />
      {!userId && (
        <TextField form={form} name="password" label="Initial password (optional)" type="password" autoComplete="new-password" hint="Leave blank to generate a temporary password." />
      )}
      <div className="sm:col-span-2">
        <Button type="submit" className="h-10" disabled={form.formState.isSubmitting}>{userId ? "Save changes" : "Create teacher"}</Button>
      </div>
    </form>
  );
}

export function ClassForm({ id, defaults }: { id?: string; defaults?: { name: string; section: string; academicYear: string } }) {
  const router = useRouter();
  const form = useForm({ resolver: zodResolver(classSchema), defaultValues: defaults ?? { name: "", section: "", academicYear: "2026-27" } });
  const onSubmit = form.handleSubmit(async (v) => {
    if (id) return handle(await updateClass(id, v), form, () => { toast.success("Class updated"); router.refresh(); });
    const r = await createClass(v);
    await handle(r, form, () => { toast.success("Class created"); if (r.ok) router.push(`/admin/classes/${r.data!.id}`); });
  });
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-start">
      <TextField form={form} name="name" label="Class name" placeholder="TE Computer Engineering" />
      <TextField form={form} name="section" label="Section" placeholder="A" />
      <TextField form={form} name="academicYear" label="Academic year" placeholder="2026-27" />
      <Button type="submit" className="h-10 sm:mt-6.5" disabled={form.formState.isSubmitting}>{id ? "Save" : "Add class"}</Button>
    </form>
  );
}

export function SubjectForm({ id, defaults, onDone }: { id?: string; defaults?: { code: string; name: string }; onDone?: () => void }) {
  const router = useRouter();
  const form = useForm({ resolver: zodResolver(subjectSchema), defaultValues: defaults ?? { code: "", name: "" } });
  const onSubmit = form.handleSubmit(async (v) => {
    const r = id ? await updateSubject(id, v) : await createSubject(v);
    await handle(r, form, () => {
      toast.success(id ? "Subject updated" : "Subject added");
      if (!id) form.reset();
      onDone?.();
      router.refresh();
    });
  });
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-[1fr_3fr_auto] sm:items-start">
      <TextField form={form} name="code" label="Code" placeholder="CS501" autoCapitalize="characters" />
      <TextField form={form} name="name" label="Subject name" />
      <Button type="submit" className="h-10 sm:mt-6.5" disabled={form.formState.isSubmitting}>{id ? "Save" : "Add subject"}</Button>
    </form>
  );
}

export function AssignTeacherForm({ classId, subjects, teachers }: { classId: string; subjects: Opt[]; teachers: Opt[] }) {
  const router = useRouter();
  const form = useForm({ resolver: zodResolver(teachingAssignmentSchema), defaultValues: { classId, subjectId: "", teacherId: "" } });
  const onSubmit = form.handleSubmit(async (v) =>
    handle(await assignTeacher(v), form, () => { toast.success("Teacher assigned"); form.reset({ classId, subjectId: "", teacherId: "" }); router.refresh(); }),
  );
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
      <SelectField form={form} name="subjectId" label="Subject" options={subjects} placeholder="Choose subject" />
      <SelectField form={form} name="teacherId" label="Teacher" options={teachers} placeholder="Choose teacher" />
      <Button type="submit" className="h-10 sm:mt-6.5" disabled={form.formState.isSubmitting}>Assign</Button>
    </form>
  );
}

type SettingsValues = {
  name: string;
  lowAttendanceThreshold: number;
  lateCountsAsPresent: boolean;
  rules: { id: string; kind: RuleKind; threshold: number; isEnabled: boolean }[];
};

export function SettingsForm({ defaults }: { defaults: SettingsValues }) {
  const router = useRouter();
  const form = useForm({ resolver: zodResolver(settingsSchema), defaultValues: defaults });
  const rules = defaults.rules;
  const watched = useWatch({ control: form.control, name: "rules" });
  const onSubmit = form.handleSubmit(async (v) =>
    handle(await updateSettings(v), form, () => { toast.success("Settings saved"); router.refresh(); }),
  );
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField form={form} name="name" label="Institution name" />
        <TextField form={form} name="lowAttendanceThreshold" label="Low-attendance threshold (%)" type="number" inputMode="numeric" min={1} max={100} />
      </div>
      <label className="flex items-start gap-3 rounded-xl border p-3">
        <input type="checkbox" className="mt-1 size-4" {...form.register("lateCountsAsPresent")} />
        <span>
          <span className="block text-sm font-medium">Count “Late” as attended</span>
          <span className="block text-xs text-muted-foreground">When off, late arrivals lower the attendance percentage like absences.</span>
        </span>
      </label>
      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-semibold">Early-warning rules</legend>
        <p className="text-xs text-muted-foreground">Rules suggest who may need support. Teachers always review a flag before acting.</p>
        {rules.map((r, i) => (
          <div key={r.id} className="grid gap-3 rounded-xl border p-3 sm:grid-cols-[1fr_10rem] sm:items-center">
            <label className="flex items-start gap-3">
              <input type="checkbox" className="mt-1 size-4" {...form.register(`rules.${i}.isEnabled`)} />
              <span>
                <span className="block text-sm font-medium">{ruleLabels[r.kind]}</span>
                <span className="block text-xs text-muted-foreground">{describeRule(r.kind, Number(watched?.[i]?.threshold ?? r.threshold))}</span>
              </span>
            </label>
            {r.kind === "LOW_ATTENDANCE" ? (
              <p className="text-xs text-muted-foreground">Uses the threshold above.</p>
            ) : (
              <TextField form={form} name={`rules.${i}.threshold`} label="Threshold" type="number" inputMode="decimal" min={0} max={100} />
            )}
            <input type="hidden" {...form.register(`rules.${i}.id`)} />
          </div>
        ))}
      </fieldset>
      <Button type="submit" className="h-10" disabled={form.formState.isSubmitting}>Save settings</Button>
    </form>
  );
}

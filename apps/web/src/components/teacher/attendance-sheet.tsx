"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { saveAttendance } from "@/actions/teaching";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Status = "PRESENT" | "ABSENT" | "LATE";
const options: { value: Status; label: string; short: string; cls: string }[] = [
  { value: "PRESENT", label: "Present", short: "P", cls: "peer-checked:bg-primary peer-checked:text-primary-foreground peer-checked:border-primary" },
  { value: "LATE", label: "Late", short: "L", cls: "peer-checked:bg-warning peer-checked:text-white peer-checked:border-warning" },
  { value: "ABSENT", label: "Absent", short: "A", cls: "peer-checked:bg-destructive peer-checked:text-white peer-checked:border-destructive" },
];

export function AttendanceSheet({
  teachingAssignmentId, date, students, existing,
}: {
  teachingAssignmentId: string;
  date: string;
  students: { id: string; name: string; roll: string | null }[];
  existing?: Record<string, Status>;
}) {
  const router = useRouter();
  const isEdit = !!existing;
  const [marks, setMarks] = useState<Record<string, Status>>(
    () => Object.fromEntries(students.map((s) => [s.id, existing?.[s.id] ?? "PRESENT"])),
  );
  const [reason, setReason] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [pending, start] = useTransition();

  const counts = useMemo(() => {
    const v = Object.values(marks);
    return { PRESENT: v.filter((x) => x === "PRESENT").length, LATE: v.filter((x) => x === "LATE").length, ABSENT: v.filter((x) => x === "ABSENT").length };
  }, [marks]);
  const changed = isEdit ? students.filter((s) => existing![s.id] && existing![s.id] !== marks[s.id]).length : 0;
  const added = isEdit ? students.filter((s) => !existing![s.id]).length : 0;

  const submit = () =>
    start(async () => {
      const r = await saveAttendance({
        teachingAssignmentId, date, reason: reason || undefined,
        records: students.map((s) => ({ studentId: s.id, status: marks[s.id]! })),
      });
      if (!r.ok) return void toast.error(r.error);
      toast.success(isEdit ? "Attendance updated" : "Attendance submitted");
      router.push(`/teacher/attendance/${r.data!.sessionId}`);
      router.refresh();
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-card p-3">
        <p className="text-sm" aria-live="polite">
          <span className="font-semibold text-primary">{counts.PRESENT}</span> present ·{" "}
          <span className="font-semibold text-warning">{counts.LATE}</span> late ·{" "}
          <span className="font-semibold text-destructive">{counts.ABSENT}</span> absent
        </p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setMarks(Object.fromEntries(students.map((s) => [s.id, "PRESENT"])))}>All present</Button>
          <Button variant="outline" size="sm" onClick={() => setMarks(Object.fromEntries(students.map((s) => [s.id, "ABSENT"])))}>All absent</Button>
        </div>
      </div>

      <ul className="divide-y rounded-2xl border bg-card">
        {students.map((s) => (
          <li key={s.id} className={cn("flex items-center gap-3 px-3 py-2.5", isEdit && existing![s.id] && existing![s.id] !== marks[s.id] && "bg-warning/10")}>
            <span className="w-8 shrink-0 text-xs text-muted-foreground tabular-nums">{s.roll}</span>
            <span className="min-w-0 flex-1 truncate text-sm font-medium" id={`n-${s.id}`}>{s.name}</span>
            <fieldset className="flex gap-1.5" aria-labelledby={`n-${s.id}`}>
              {options.map((o) => (
                <label key={o.value} className="relative">
                  <input
                    type="radio" name={`s-${s.id}`} value={o.value} className="peer sr-only"
                    checked={marks[s.id] === o.value}
                    onChange={() => setMarks((m) => ({ ...m, [s.id]: o.value }))}
                  />
                  <span className={cn("grid size-10 cursor-pointer place-items-center rounded-xl border text-sm font-semibold text-muted-foreground transition-colors peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50", o.cls)}>
                    <span aria-hidden="true">{o.short}</span>
                    <span className="sr-only">{o.label}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          </li>
        ))}
      </ul>

      {isEdit && changed > 0 && (
        <div className="space-y-1.5">
          <label htmlFor="reason" className="text-sm font-medium">Reason for changes (required, kept in the audit trail)</label>
          <Input id="reason" className="h-10" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Student showed medical note" />
        </div>
      )}

      {!reviewing ? (
        <Button className="h-11 w-full sm:w-auto" onClick={() => setReviewing(true)} disabled={isEdit && changed + added === 0}>
          {isEdit ? `Review ${changed + added} change${changed + added === 1 ? "" : "s"}` : "Review attendance"}
        </Button>
      ) : (
        <div role="region" aria-label="Review before submitting" className="space-y-3 rounded-2xl border border-primary/30 bg-accent/40 p-4">
          <p className="text-sm">
            {isEdit
              ? `You are changing ${changed} record${changed === 1 ? "" : "s"}. Each change is logged with your reason.`
              : `Submit attendance for ${students.length} students: ${counts.PRESENT} present, ${counts.LATE} late, ${counts.ABSENT} absent.`}
          </p>
          {counts.ABSENT > 0 && (
            <p className="text-xs text-muted-foreground">
              Absent: {students.filter((s) => marks[s.id] === "ABSENT").map((s) => s.name).join(", ")}
            </p>
          )}
          <div className="flex gap-2">
            <Button className="h-10" onClick={submit} disabled={pending || (changed > 0 && !reason.trim())}>{pending ? "Saving…" : "Confirm & submit"}</Button>
            <Button variant="outline" className="h-10" onClick={() => setReviewing(false)}>Back</Button>
          </div>
        </div>
      )}
    </div>
  );
}

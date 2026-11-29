"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveMarks } from "@/actions/teaching";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { markPercentage } from "@stc/core";

type Row = { studentId: string; name: string; roll: string | null; obtained: string; isAbsent: boolean; feedback: string };

export function MarksSheet({ assessmentId, maxMarks, published, initial }: { assessmentId: string; maxMarks: number; published: boolean; initial: Row[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const update = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const errorFor = (r: Row) => {
    if (r.isAbsent || r.obtained === "") return undefined;
    const n = Number(r.obtained);
    if (Number.isNaN(n) || n < 0) return "Enter 0 or more";
    if (n > maxMarks) return `Max ${maxMarks}`;
    if (Math.round(n * 100) !== n * 100) return "2 decimals max";
  };
  const invalid = rows.some(errorFor);
  const missing = rows.filter((r) => !r.isAbsent && r.obtained === "").length;

  const save = (publish: boolean) =>
    start(async () => {
      const r = await saveMarks(
        {
          assessmentId, reason: reason || undefined,
          marks: rows.map((x) => ({
            studentId: x.studentId, isAbsent: x.isAbsent,
            obtained: x.isAbsent || x.obtained === "" ? null : Number(x.obtained),
            feedback: x.feedback || undefined,
          })),
        },
        publish,
      );
      if (!r.ok) return void toast.error(r.error);
      toast.success(publish ? "Results published to students" : published ? "Changes saved" : "Draft saved");
      router.refresh();
    });

  return (
    <div className="space-y-4">
      <ul className="divide-y rounded-2xl border bg-card">
        {rows.map((r, i) => {
          const err = errorFor(r);
          const p = !r.isAbsent && r.obtained !== "" && !err ? markPercentage(Number(r.obtained), maxMarks) : null;
          return (
            <li key={r.studentId} className="grid gap-2 px-3 py-3 sm:grid-cols-[2rem_1fr_9rem_6rem_1.4fr] sm:items-center">
              <span className="hidden text-xs text-muted-foreground tabular-nums sm:block">{r.roll}</span>
              <span className="text-sm font-medium" id={`m-${r.studentId}`}>
                <span className="text-muted-foreground sm:hidden">{r.roll} · </span>{r.name}
              </span>
              {/* Mobile: marks, absent and % share one line; from sm they become grid columns. */}
              <div className="flex items-center gap-3 sm:contents">
                <div className="flex items-center gap-2">
                  <Input
                    type="number" inputMode="decimal" step="0.5" min={0} max={maxMarks}
                    aria-labelledby={`m-${r.studentId}`} aria-invalid={!!err} aria-describedby={err ? `e-${r.studentId}` : undefined}
                    className="h-10 w-20 tabular-nums sm:w-24" value={r.obtained} disabled={r.isAbsent}
                    onChange={(e) => update(i, { obtained: e.target.value })}
                  />
                  <span className="text-xs text-muted-foreground">/ {maxMarks}</span>
                </div>
                <label className="flex min-h-10 items-center gap-2 text-sm sm:text-xs">
                  <input type="checkbox" className="size-4" checked={r.isAbsent} onChange={(e) => update(i, { isAbsent: e.target.checked, obtained: "" })} />
                  Absent
                </label>
                <span className="ml-auto text-xs tabular-nums text-muted-foreground sm:hidden">{p !== null ? `${p}%` : ""}</span>
              </div>
              <div>
                <Input aria-label={`Feedback for ${r.name}`} placeholder="Feedback (optional)" className="h-10" value={r.feedback}
                  onChange={(e) => update(i, { feedback: e.target.value })} />
                {err && <p id={`e-${r.studentId}`} className="mt-1 text-xs font-medium text-destructive">{err}</p>}
              </div>
            </li>
          );
        })}
      </ul>

      {published && (
        <div className="space-y-1.5">
          <label htmlFor="reason" className="text-sm font-medium">Reason for changing published marks (required for any change)</label>
          <Input id="reason" className="h-10" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Re-evaluation request" />
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button variant={published ? "default" : "outline"} className="h-10" disabled={pending || invalid} onClick={() => save(false)}>
          {published ? "Save changes" : "Save draft"}
        </Button>
        {!published && (
          <AlertDialog>
            <AlertDialogTrigger render={<Button className="h-10" disabled={pending || invalid} />}>Publish results</AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Publish results?</AlertDialogTitle>
                <AlertDialogDescription>
                  {missing > 0
                    ? `${missing} student(s) still have no marks. Enter marks or mark them absent first.`
                    : "Students will see their marks and feedback immediately. Later changes require a reason and are audited."}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction disabled={missing > 0} onClick={() => save(true)}>Publish</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
    </div>
  );
}

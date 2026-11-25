import { isoDate } from "@stc/core";
import type { ReportFilters } from "@/services/report.service";

type SP = Record<string, string | string[] | undefined>;
const str = (v: unknown) => (typeof v === "string" && v.length < 64 ? v : undefined);
const day = (v: unknown) => (isoDate.safeParse(v).success ? (v as string) : undefined);

export function parseFilters(sp: SP): ReportFilters {
  return { classId: str(sp.classId), subjectId: str(sp.subjectId), studentId: str(sp.studentId), from: day(sp.from), to: day(sp.to) };
}

export function filterQuery(f: ReportFilters & { type?: string }) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v) q.set(k, v);
  return q.toString();
}

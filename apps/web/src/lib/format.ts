import { format } from "date-fns";

/** @db.Date values arrive as UTC midnight; format them without a timezone shift. */
export function fmtDay(d: Date, pattern = "d MMM yyyy") {
  return format(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), pattern);
}
export const fmtDateTime = (d: Date) => format(d, "d MMM yyyy, h:mm a");
export const toIsoDay = (d: Date) => d.toISOString().slice(0, 10);
export const parseIsoDay = (s: string) => new Date(`${s}T00:00:00.000Z`);
export const todayIso = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
};
export const pct = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${v}%`);
export const titleCase = (s: string) =>
  s.toLowerCase().split("_").map((w) => w[0]!.toUpperCase() + w.slice(1)).join(" ");
export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");

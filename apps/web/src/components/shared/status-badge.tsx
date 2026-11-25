import { Badge } from "@/components/ui/badge";
import { titleCase } from "@/lib/format";
import { cn } from "@/lib/utils";

const tone: Record<string, string> = {
  PRESENT: "bg-accent text-accent-foreground",
  LATE: "bg-warning/15 text-warning",
  ABSENT: "bg-destructive/10 text-destructive",
  PUBLISHED: "bg-accent text-accent-foreground",
  DRAFT: "bg-muted text-muted-foreground",
  SUBMITTED: "bg-accent text-accent-foreground",
  REVIEWED: "bg-primary text-primary-foreground",
  NOT_SUBMITTED: "bg-destructive/10 text-destructive",
  OPEN: "bg-warning/15 text-warning",
  IN_REVIEW: "bg-secondary text-secondary-foreground",
  RESOLVED: "bg-accent text-accent-foreground",
  DISMISSED: "bg-muted text-muted-foreground",
  ACTIVE: "bg-accent text-accent-foreground",
  INACTIVE: "bg-muted text-muted-foreground",
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return <Badge className={cn("border-0", tone[status] ?? "bg-muted text-muted-foreground")}>{label ?? titleCase(status)}</Badge>;
}

/** Percentage with a low-value hint that never relies on color alone. */
export function PctValue({ value, low }: { value: number | null; low?: number }) {
  if (value === null) return <span className="text-muted-foreground">—</span>;
  const isLow = low !== undefined && value < low;
  return (
    <span className={cn("tabular-nums", isLow && "font-medium text-destructive")}>
      {value}%{isLow && <span className="sr-only"> (below {low}%)</span>}
      {isLow && <span aria-hidden="true"> ↓</span>}
    </span>
  );
}

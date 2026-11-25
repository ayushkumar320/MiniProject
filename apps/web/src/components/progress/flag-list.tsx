import Link from "next/link";
import { HeartHandshake } from "lucide-react";
import type { FlagStatus } from "@stc/db";
import { ruleLabels, type RuleKind } from "@stc/core";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { fmtDay } from "@/lib/format";

export type FlagItem = {
  id: string; status: FlagStatus; explanation: string; createdAt: Date; reviewNote: string | null;
  rule: { kind: RuleKind };
  student: { id: string; user: { name: string }; class: { name: string; section: string } | null };
  _count: { interventions: number };
};

export function FlagList({ flags, basePath }: { flags: FlagItem[]; basePath: string }) {
  if (flags.length === 0)
    return <EmptyState icon={HeartHandshake} title="No warnings to review" description="When a warning rule is triggered, the student appears here with the reason." />;
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {flags.map((f) => (
        <li key={f.id}>
          <Link href={`${basePath}/${f.student.id}`} className="block h-full rounded-2xl border bg-card p-4 shadow-xs transition-colors hover:border-primary/40 hover:bg-accent/30">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium">{f.student.user.name}</p>
                <p className="text-xs text-muted-foreground">{f.student.class ? `${f.student.class.name} · ${f.student.class.section}` : "No class"}</p>
              </div>
              <StatusBadge status={f.status} />
            </div>
            <p className="mt-3 text-sm font-medium text-warning">{ruleLabels[f.rule.kind]}</p>
            <p className="mt-0.5 text-sm text-muted-foreground">{f.explanation}</p>
            <p className="mt-3 text-xs text-muted-foreground">
              Raised {fmtDay(f.createdAt)} · {f._count.interventions} follow-up{f._count.interventions === 1 ? "" : "s"}
              {f.reviewNote && <> · Note: {f.reviewNote}</>}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

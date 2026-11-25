// Early-warning rule evaluation. Pure: takes indicators, returns which rules fired and why.
// Warnings assist teachers; they never decide anything on their own.
import { isDeclining } from "./calculations";

export type RuleKind =
  | "LOW_ATTENDANCE"
  | "LOW_AVERAGE_MARKS"
  | "MISSING_ASSIGNMENTS"
  | "DECLINING_PERFORMANCE";

export type Rule = { id: string; kind: RuleKind; threshold: number; isEnabled: boolean };

export type Indicators = {
  attendancePct: number | null; // null = no sessions yet
  averageMarkPct: number | null; // null = no published marks yet
  missingAssignments: number; // past due, not submitted
  assessmentTrend: number[]; // chronological % of published assessments
};

export type Trigger = { ruleId: string; kind: RuleKind; observedValue: number; explanation: string };

export const ruleLabels: Record<RuleKind, string> = {
  LOW_ATTENDANCE: "Low attendance",
  LOW_AVERAGE_MARKS: "Low average marks",
  MISSING_ASSIGNMENTS: "Missing assignments",
  DECLINING_PERFORMANCE: "Declining performance",
};

export function describeRule(kind: RuleKind, threshold: number): string {
  switch (kind) {
    case "LOW_ATTENDANCE":
      return `Attendance below ${threshold}%`;
    case "LOW_AVERAGE_MARKS":
      return `Average assessment marks below ${threshold}%`;
    case "MISSING_ASSIGNMENTS":
      return `${threshold} or more past-due assignments not submitted`;
    case "DECLINING_PERFORMANCE":
      return `Scores fell in ${threshold} consecutive assessments`;
  }
}

export function evaluateRules(ind: Indicators, rules: readonly Rule[]): Trigger[] {
  const out: Trigger[] = [];
  for (const r of rules) {
    if (!r.isEnabled) continue;
    const rule = describeRule(r.kind, r.threshold);
    switch (r.kind) {
      case "LOW_ATTENDANCE":
        if (ind.attendancePct !== null && ind.attendancePct < r.threshold)
          out.push({ ruleId: r.id, kind: r.kind, observedValue: ind.attendancePct,
            explanation: `${rule}: current attendance is ${ind.attendancePct}%.` });
        break;
      case "LOW_AVERAGE_MARKS":
        if (ind.averageMarkPct !== null && ind.averageMarkPct < r.threshold)
          out.push({ ruleId: r.id, kind: r.kind, observedValue: ind.averageMarkPct,
            explanation: `${rule}: current average is ${ind.averageMarkPct}%.` });
        break;
      case "MISSING_ASSIGNMENTS":
        if (ind.missingAssignments >= r.threshold)
          out.push({ ruleId: r.id, kind: r.kind, observedValue: ind.missingAssignments,
            explanation: `${rule}: ${ind.missingAssignments} assignment(s) are past due without a submission.` });
        break;
      case "DECLINING_PERFORMANCE": {
        const n = Math.max(1, Math.round(r.threshold));
        if (isDeclining(ind.assessmentTrend, n)) {
          const tail = ind.assessmentTrend.slice(-(n + 1));
          out.push({ ruleId: r.id, kind: r.kind, observedValue: tail.at(-1)!,
            explanation: `${rule}: recent scores ${tail.map((v) => `${v}%`).join(" → ")}.` });
        }
        break;
      }
    }
  }
  return out;
}

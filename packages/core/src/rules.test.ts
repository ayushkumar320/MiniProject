import { describe, expect, it } from "vitest";
import { evaluateRules, type Rule } from "./rules";

const rules: Rule[] = [
  { id: "a", kind: "LOW_ATTENDANCE", threshold: 75, isEnabled: true },
  { id: "m", kind: "LOW_AVERAGE_MARKS", threshold: 40, isEnabled: true },
  { id: "x", kind: "MISSING_ASSIGNMENTS", threshold: 3, isEnabled: true },
  { id: "d", kind: "DECLINING_PERFORMANCE", threshold: 3, isEnabled: true },
];
const healthy = { attendancePct: 90, averageMarkPct: 70, missingAssignments: 0, assessmentTrend: [60, 70, 65, 80] };

describe("evaluateRules", () => {
  it("fires nothing for a healthy student", () => {
    expect(evaluateRules(healthy, rules)).toEqual([]);
  });
  it("explains each triggered rule with the observed value", () => {
    const t = evaluateRules(
      { attendancePct: 68, averageMarkPct: 35, missingAssignments: 3, assessmentTrend: [80, 70, 60, 50] },
      rules,
    );
    expect(t.map((x) => x.kind)).toEqual([
      "LOW_ATTENDANCE", "LOW_AVERAGE_MARKS", "MISSING_ASSIGNMENTS", "DECLINING_PERFORMANCE",
    ]);
    expect(t[0]!.explanation).toContain("68%");
    expect(t[3]!.explanation).toContain("80% → 70% → 60% → 50%");
  });
  it("treats no data as no warning, and skips disabled rules", () => {
    const t = evaluateRules(
      { attendancePct: null, averageMarkPct: null, missingAssignments: 5, assessmentTrend: [] },
      rules.map((r) => (r.kind === "MISSING_ASSIGNMENTS" ? { ...r, isEnabled: false } : r)),
    );
    expect(t).toEqual([]);
  });
  it("boundary: exactly at threshold does not trigger attendance", () => {
    expect(evaluateRules({ ...healthy, attendancePct: 75 }, rules)).toEqual([]);
  });
});

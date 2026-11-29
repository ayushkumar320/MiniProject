// Pure academic calculations shared by services and UI. No DB access here.

export type AttendanceMark = "PRESENT" | "ABSENT" | "LATE";

/** Round to 2 decimals without float drift for display/storage (e.g. 81.43). */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Attendance % = attended sessions / conducted sessions × 100.
 * Policy: LATE counts as attended when lateCountsAsPresent is true (institution default).
 * Returns null when no sessions were conducted — "no data" is not 0%.
 */
export function attendancePercentage(
  statuses: readonly AttendanceMark[],
  lateCountsAsPresent = true,
): number | null {
  if (statuses.length === 0) return null;
  const attended = statuses.filter(
    (s) => s === "PRESENT" || (lateCountsAsPresent && s === "LATE"),
  ).length;
  return round2((attended / statuses.length) * 100);
}

/** Percentage = obtained / max × 100. e.g. 57/70 → 81.43. */
export function markPercentage(obtained: number, maxMarks: number): number {
  if (maxMarks <= 0) throw new RangeError("maxMarks must be positive");
  return round2((obtained / maxMarks) * 100);
}

export function average(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return round2(values.reduce((a, b) => a + b, 0) / values.length);
}

/** True when the last `n` values are strictly decreasing (n consecutive drops need n+1 points). */
export function isDeclining(chronological: readonly number[], n: number): boolean {
  if (n < 1 || chronological.length < n + 1) return false;
  const tail = chronological.slice(-(n + 1));
  return tail.every((v, i) => i === 0 || v < tail[i - 1]!);
}

/** Score an MCQ attempt: one point per correct answer. Missing/skipped answers score 0. */
export function gradeQuiz(questions: { answer: number }[], answers: number[]): number {
  return questions.reduce((n, q, i) => n + (answers[i] === q.answer ? 1 : 0), 0);
}

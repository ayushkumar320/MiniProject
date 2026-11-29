import { describe, expect, it } from "vitest";
import { attendancePercentage, average, gradeQuiz, isDeclining, markPercentage } from "./calculations";

describe("attendancePercentage", () => {
  it("returns null with no sessions", () => {
    expect(attendancePercentage([])).toBeNull();
  });
  it("counts LATE as present by default", () => {
    expect(attendancePercentage(["PRESENT", "LATE", "ABSENT", "PRESENT"])).toBe(75);
  });
  it("excludes LATE when policy says so", () => {
    expect(attendancePercentage(["PRESENT", "LATE", "ABSENT", "PRESENT"], false)).toBe(50);
  });
  it("rounds to 2 decimals", () => {
    expect(attendancePercentage(["PRESENT", "PRESENT", "ABSENT"])).toBe(66.67);
  });
});

describe("markPercentage", () => {
  it("matches the spec example 57/70", () => {
    expect(markPercentage(57, 70)).toBe(81.43);
  });
  it("rejects non-positive max", () => {
    expect(() => markPercentage(1, 0)).toThrow(RangeError);
  });
});

describe("average / isDeclining", () => {
  it("averages", () => {
    expect(average([40, 50, 61])).toBe(50.33);
    expect(average([])).toBeNull();
  });
  it("detects n consecutive drops", () => {
    expect(isDeclining([80, 70, 60, 50], 3)).toBe(true);
    expect(isDeclining([80, 70, 75, 50], 3)).toBe(false);
    expect(isDeclining([70, 60], 3)).toBe(false);
  });
});

describe("gradeQuiz", () => {
  it("counts correct answers, skipped and missing score 0", () => {
    const qs = [{ answer: 0 }, { answer: 2 }, { answer: 1 }, { answer: 3 }];
    expect(gradeQuiz(qs, [0, 2, -1])).toBe(2);
    expect(gradeQuiz(qs, [0, 2, 1, 3])).toBe(4);
  });
});

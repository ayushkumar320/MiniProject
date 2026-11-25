import { describe, expect, it } from "vitest";
import { classSchema, marksSchema, studentSchema } from "./validations";

describe("validations", () => {
  it("accepts international names and normalises email", () => {
    const r = studentSchema.parse({ name: "Zoë D'Souza", email: " A@B.COM ", studentCode: "S1" });
    expect(r.email).toBe("a@b.com");
    expect(r.classId).toBeUndefined();
  });
  it("rejects bad academic year", () => {
    expect(classSchema.safeParse({ name: "TE", section: "A", academicYear: "2026" }).success).toBe(false);
  });
  it("rejects negative marks", () => {
    const r = marksSchema.safeParse({
      assessmentId: "x",
      marks: [{ studentId: "s", obtained: -1, isAbsent: false }],
    });
    expect(r.success).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { classSchema, marksSchema, signupSchema, studentSchema } from "./validations";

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
  it("sign-up allows only student or teacher roles", () => {
    const base = { name: "Asha Rao", email: "asha@x.com", password: "secret123" };
    expect(signupSchema.safeParse({ ...base, role: "STUDENT" }).success).toBe(true);
    expect(signupSchema.safeParse({ ...base, role: "ADMIN" }).success).toBe(false);
    expect(signupSchema.safeParse({ ...base, role: "TEACHER", password: "short" }).success).toBe(false);
  });
});

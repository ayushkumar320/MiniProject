import "server-only";
import { prisma } from "@stc/db";

/** Dropdown options for filters, scoped to the institution. */
export async function filterOptions(institutionId: string, classId?: string) {
  const [classes, subjects, students] = await Promise.all([
    prisma.class.findMany({ where: { institutionId }, orderBy: [{ name: "asc" }, { section: "asc" }] }),
    prisma.subject.findMany({ where: { institutionId }, orderBy: { code: "asc" } }),
    classId
      ? prisma.studentProfile.findMany({ where: { classId }, include: { user: true }, orderBy: { rollNumber: "asc" } })
      : Promise.resolve([]),
  ]);
  return {
    classes: classes.map((c) => ({ value: c.id, label: `${c.name} · ${c.section}` })),
    subjects: subjects.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` })),
    students: students.map((s) => ({ value: s.id, label: `${s.rollNumber ?? "–"} · ${s.user.name}` })),
  };
}

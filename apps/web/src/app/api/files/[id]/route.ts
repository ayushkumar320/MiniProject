import { NextResponse } from "next/server";
import { prisma } from "@stc/db";
import { getCurrentUser } from "@/lib/auth/session";
import { readStored } from "@/lib/storage";

/** Every file download goes through here: uploads are never publicly addressable. */
export async function GET(_req: Request, ctx: RouteContext<"/api/files/[id]">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const file = await prisma.storedFile.findUnique({
    where: { id },
    include: {
      uploadedBy: { select: { institutionId: true } },
      assignments: { select: { classId: true, subjectId: true } },
      submissions: { select: { studentId: true, assignment: { select: { classId: true, subjectId: true } } } },
    },
  });
  if (!file || file.uploadedBy.institutionId !== user.institutionId) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const teaches = async (classId: string, subjectId: string) =>
    !!user.teacherProfile &&
    (await prisma.teachingAssignment.count({ where: { classId, subjectId, teacherId: user.teacherProfile.id } })) > 0;

  let allowed = user.role === "ADMIN" || file.uploadedById === user.id;
  if (!allowed && user.role === "STUDENT") {
    allowed =
      file.submissions.some((s) => s.studentId === user.studentProfile?.id) ||
      file.assignments.some((a) => a.classId === user.studentProfile?.classId);
  }
  if (!allowed && user.role === "TEACHER") {
    for (const s of file.submissions) if (await teaches(s.assignment.classId, s.assignment.subjectId)) allowed = true;
    for (const a of file.assignments) if (await teaches(a.classId, a.subjectId)) allowed = true;
  }
  if (!allowed) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const bytes = await readStored(file.storageKey);
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(bytes.length),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.originalName)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}

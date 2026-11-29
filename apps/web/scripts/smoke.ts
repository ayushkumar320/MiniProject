/**
 * Smoke test: signs in as each demo role and GETs every page (dynamic ids resolved from the DB).
 * Run against a running dev/prod server: pnpm --filter @stc/web exec tsx scripts/smoke.ts [baseUrl]
 */
import "dotenv/config";
import { prisma } from "@stc/db";
import { signSession, SESSION_COOKIE, type Role } from "../src/lib/auth/session-token";

const base = process.argv[2] ?? "http://localhost:3000";

(async () => {
  const user = (email: string) => prisma.user.findUniqueOrThrow({ where: { email }, include: { studentProfile: true, teacherProfile: true } });
  const admin = await user("admin@stconnect.test");
  const teacher = await user("priya.nair@stconnect.test");
  const student = await user("rahul.sharma@student.stconnect.test");
  const tid = teacher.teacherProfile!.id;
  const mine = { class: { teachingAssignments: { some: { teacherId: tid } } } };
  const [cls, stu, tch, assess, assign, sess, tConvo, sConvo, sAssign, quiz] = await Promise.all([
    prisma.class.findFirstOrThrow(), prisma.studentProfile.findFirstOrThrow(), prisma.teacherProfile.findFirstOrThrow(),
    prisma.assessment.findFirstOrThrow({ where: mine }), prisma.assignment.findFirstOrThrow({ where: mine }),
    prisma.attendanceSession.findFirstOrThrow({ where: { takenById: tid } }),
    prisma.conversation.findFirstOrThrow({ where: { teacherId: teacher.id } }),
    prisma.conversation.findFirstOrThrow({ where: { studentId: student.id } }),
    prisma.assignment.findFirstOrThrow({ where: { classId: student.studentProfile!.classId! } }),
    prisma.assessment.findFirst({ where: { classId: student.studentProfile!.classId!, type: "QUIZ", NOT: { questions: { equals: null as never } } } }),
  ]);
  const rahulId = student.studentProfile!.id;
  const routes: Record<Role, string[]> = {
    ADMIN: ["", "/account", "/announcements", "/assessments", "/assignments", "/attendance", "/classes", `/classes/${cls.id}`, "/progress",
      `/progress/${stu.id}`, "/reports", "/settings", "/students", `/students/${stu.id}`, "/students/new", "/subjects", "/teachers",
      `/teachers/${tch.id}`, "/teachers/new"].map((p) => `/admin${p}`),
    TEACHER: ["", "/account", "/announcements", "/assessments", `/assessments/${assess.id}`, "/assessments/new", "/assessments/quiz/new",
      "/assignments", `/assignments/${assign.id}`, "/assignments/new", "/attendance", `/attendance/${sess.id}`, "/attendance/take",
      "/classes", "/messages", `/messages/${tConvo.id}`, "/progress", `/progress/${rahulId}`].map((p) => `/teacher${p}`),
    STUDENT: ["", "/announcements", "/assignments", `/assignments/${sAssign.id}`, "/attendance", "/messages", `/messages/${sConvo.id}`,
      "/profile", "/progress", "/results", "/quizzes", ...(quiz ? [`/quizzes/${quiz.id}`] : [])].map((p) => `/student${p}`),
  };
  const ids = { ADMIN: admin.id, TEACHER: teacher.id, STUDENT: student.id };
  let failed = 0;
  for (const role of Object.keys(routes) as Role[]) {
    const cookie = `${SESSION_COOKIE}=${await signSession({ userId: ids[role], role })}`;
    for (const path of routes[role]) {
      const r = await fetch(base + path, { headers: { cookie }, redirect: "manual" });
      const ok = r.status === 200;
      if (!ok) failed++;
      console.log(`${ok ? "ok  " : "FAIL"} ${r.status} ${role.padEnd(7)} ${path}`);
    }
  }
  for (const path of ["/", "/login", "/signup"]) {
    const r = await fetch(base + path);
    if (r.status !== 200) failed++;
    console.log(`${r.status === 200 ? "ok  " : "FAIL"} ${r.status} public  ${path}`);
  }
  await prisma.$disconnect();
  console.log(failed ? `\n${failed} route(s) failed` : "\nAll routes OK");
  process.exit(failed ? 1 : 0);
})();

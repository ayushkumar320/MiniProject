/**
 * Development/demo seed. Wipes all data and creates a realistic institution.
 * Run: pnpm db:seed   (refuses to run with NODE_ENV=production)
 * Demo password comes from SEED_PASSWORD (default documented in README).
 */
import "dotenv/config";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { put } from "@vercel/blob";
import { prisma, type AssessmentType, type AttendanceStatus } from "@stc/db";
import { evaluateProgress } from "../src/services/progress.service";

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to seed a production database.");
  process.exit(1);
}

const PASSWORD = process.env.SEED_PASSWORD ?? "Demo@12345";
const DOMAIN = "stconnect.test";

// Deterministic RNG so every seed produces the same demo.
let state = 20261125;
const rand = () => ((state = (state * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)]!;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

const DAY = 86_400_000;
const today = new Date();
const utcDay = (offsetDays: number) => {
  const d = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) + offsetDays * DAY);
  return d;
};
const at = (offsetDays: number, hour: number) => {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offsetDays, hour, 0, 0);
  return d;
};

const useBlob = !!process.env.BLOB_READ_WRITE_TOKEN;
const uploadDir = path.resolve(process.cwd(), process.env.UPLOAD_DIR ?? "./uploads");

async function storeText(name: string, content: string, uploadedById: string) {
  const storageKey = `${randomUUID()}.txt`;
  // Same driver choice as src/lib/storage.ts (server-only, so not importable here).
  if (useBlob) await put(`uploads/${storageKey}`, content, { access: "private", addRandomSuffix: false });
  else await writeFile(path.join(uploadDir, storageKey), content);
  return prisma.storedFile.create({
    data: { storageKey, originalName: name, mimeType: "text/plain", sizeBytes: Buffer.byteLength(content), uploadedById },
  });
}

const slug = (name: string) => name.toLowerCase().replace(/[^a-z ]/g, "").trim().replace(/\s+/g, ".");

async function main() {
  console.log("Resetting data…");
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`);
  // ponytail: old Blob objects from previous seeds are left orphaned; clear the store by hand if it fills up.
  if (!useBlob) {
    await rm(uploadDir, { recursive: true, force: true });
    await mkdir(uploadDir, { recursive: true });
  }

  const passwordHash = await bcrypt.hash(PASSWORD, 10);

  const inst = await prisma.institution.create({
    data: {
      name: "Greenfield Institute of Technology",
      lowAttendanceThreshold: 75,
      lateCountsAsPresent: true,
      warningRules: {
        create: [
          { kind: "LOW_ATTENDANCE", threshold: 75 },
          { kind: "LOW_AVERAGE_MARKS", threshold: 40 },
          { kind: "MISSING_ASSIGNMENTS", threshold: 3 },
          { kind: "DECLINING_PERFORMANCE", threshold: 3 },
        ],
      },
    },
  });

  const admin = await prisma.user.create({
    data: { institutionId: inst.id, email: `admin@${DOMAIN}`, name: "Meera Iyer", role: "ADMIN", passwordHash },
  });

  const teacherDefs = [
    ["Priya Nair", "T-1001", "Computer Engineering", "Assistant Professor"],
    ["Arjun Mehta", "T-1002", "Computer Engineering", "Associate Professor"],
    ["Sneha Kulkarni", "T-1003", "Computer Engineering", "Assistant Professor"],
    ["Rohan Desai", "T-1004", "Information Technology", "Professor"],
    ["Farah Khan", "T-1005", "Information Technology", "Assistant Professor"],
  ] as const;
  const teachers = await Promise.all(
    teacherDefs.map(([name, code, department, designation]) =>
      prisma.user.create({
        data: {
          institutionId: inst.id, email: `${slug(name)}@${DOMAIN}`, name, role: "TEACHER", passwordHash,
          teacherProfile: { create: { employeeCode: code, department, designation, phone: `+91 98200 ${code.slice(2)}0` } },
        },
        include: { teacherProfile: true },
      }),
    ),
  );
  const T = (i: number) => teachers[i]!;

  const subjectDefs = [
    ["CS501", "Software Engineering & Project Management"],
    ["CS502", "Database Management Systems"],
    ["CS503", "Computer Networks"],
    ["CS504", "Theory of Computation"],
    ["IT301", "Data Structures"],
    ["IT302", "Object Oriented Programming"],
  ] as const;
  const subjects = Object.fromEntries(
    await Promise.all(
      subjectDefs.map(async ([code, name]) => [code, await prisma.subject.create({ data: { institutionId: inst.id, code, name } })] as const),
    ),
  );

  const teA = await prisma.class.create({ data: { institutionId: inst.id, name: "TE Computer Engineering", section: "A", academicYear: "2026-27" } });
  const teB = await prisma.class.create({ data: { institutionId: inst.id, name: "TE Computer Engineering", section: "B", academicYear: "2026-27" } });
  const seIt = await prisma.class.create({ data: { institutionId: inst.id, name: "SE Information Technology", section: "A", academicYear: "2026-27" } });

  // [class, subject code, teacher index, weekdays (1=Mon)]
  const taDefs = [
    [teA, "CS501", 0, [1, 3]], [teA, "CS502", 1, [2, 4]], [teA, "CS503", 2, [1, 5]], [teA, "CS504", 3, [3, 5]],
    [teB, "CS501", 0, [2, 4]], [teB, "CS502", 1, [1, 3]], [teB, "CS503", 2, [2, 5]],
    [seIt, "IT301", 4, [1, 4]], [seIt, "IT302", 3, [2, 5]],
  ] as const;
  const tas = [];
  for (const [cls, code, ti, days] of taDefs) {
    const ta = await prisma.teachingAssignment.create({
      data: { classId: cls.id, subjectId: subjects[code]!.id, teacherId: T(ti).teacherProfile!.id },
    });
    tas.push({ ...ta, cls, code, teacher: T(ti), days: days as readonly number[] });
  }

  const firstNames = ["Aarav", "Ananya", "Ishaan", "Diya", "Vihaan", "Saanvi", "Aditya", "Kavya", "Reyansh", "Myra", "Arnav", "Tara", "Kabir", "Nisha", "Dev", "Pooja", "Siddharth", "Riya", "Yash", "Aisha", "Omkar", "Shreya", "Nikhil", "Zara", "Pranav", "Meghna", "Harsh", "Ira", "Varun", "Lavanya", "Aryan"];
  const lastNames = ["Patil", "Joshi", "Shah", "Reddy", "Gupta", "Pillai", "Bose", "Menon", "Rao", "Chopra", "Das", "Fernandes", "Kapoor", "Sinha", "Malhotra", "Bhat"];

  type S = { id: string; userId: string; classId: string; name: string; attend: number; ability: number; drift: number; diligence: number };
  const students: S[] = [];
  let code = 2026001;
  const used = new Set<string>();
  const roster: [typeof teA, number][] = [[teA, 12], [teB, 12], [seIt, 10]];
  for (const [cls, count] of roster) {
    for (let i = 1; i <= count; i++) {
      let name: string;
      let profile = { attend: 0.8 + rand() * 0.18, ability: 0.5 + rand() * 0.4, drift: 0, diligence: 0.75 + rand() * 0.25 };
      if (cls === teA && i === 1) {
        name = "Rahul Sharma"; // the spec's example: low attendance, middling marks, missing work
        profile = { attend: 0.66, ability: 0.5, drift: 0, diligence: 0.25 };
      } else if (cls === teA && i === 2) {
        name = "Kunal Verma"; // declining performance
        profile = { attend: 0.9, ability: 0.85, drift: -0.12, diligence: 0.9 };
      } else if (cls === teB && i === 3) {
        name = "Sana Qureshi"; // low marks
        profile = { attend: 0.84, ability: 0.3, drift: 0, diligence: 0.7 };
      } else {
        do name = `${pick(firstNames)} ${pick(lastNames)}`; while (used.has(name));
      }
      used.add(name);
      const u = await prisma.user.create({
        data: {
          institutionId: inst.id, email: `${slug(name)}@student.${DOMAIN}`, name, role: "STUDENT", passwordHash,
          studentProfile: {
            create: {
              studentCode: `S${code++}`, classId: cls.id, rollNumber: String(i).padStart(2, "0"),
              dateOfBirth: new Date(Date.UTC(2005 + Math.floor(rand() * 2), Math.floor(rand() * 12), 1 + Math.floor(rand() * 27))),
            },
          },
        },
        include: { studentProfile: true },
      });
      students.push({ id: u.studentProfile!.id, userId: u.id, classId: cls.id, name, ...profile });
    }
  }
  const inClass = (classId: string) => students.filter((s) => s.classId === classId);

  console.log("Attendance…");
  for (const ta of tas) {
    for (let off = -42; off <= -1; off++) {
      const d = utcDay(off);
      if (!ta.days.includes(d.getUTCDay())) continue;
      await prisma.attendanceSession.create({
        data: {
          classId: ta.classId, subjectId: ta.subjectId, date: d, takenById: ta.teacherId,
          records: {
            create: inClass(ta.classId).map((s) => {
              const r = rand();
              const status: AttendanceStatus = r < s.attend ? (r > s.attend - 0.05 ? "LATE" : "PRESENT") : "ABSENT";
              return { studentId: s.id, status };
            }),
          },
        },
      });
    }
  }

  console.log("Assessments…");
  const plan: [string, AssessmentType, number, number][] = [
    ["Quiz 1", "QUIZ", -35, 20],
    ["Unit Test 1", "INTERNAL_TEST", -24, 30],
    ["Practical Assessment", "PRACTICAL", -14, 25],
    ["Quiz 2", "QUIZ", -6, 20],
  ];
  for (const ta of tas) {
    for (const [idx, [title, type, off, max]] of plan.entries()) {
      await prisma.assessment.create({
        data: {
          classId: ta.classId, subjectId: ta.subjectId, createdById: ta.teacherId, title, type, date: utcDay(off),
          maxMarks: max, status: "PUBLISHED", publishedAt: at(off + 2, 16),
          marks: {
            create: inClass(ta.classId).map((s) => {
              const absent = rand() > 0.97;
              const p = clamp(s.ability + s.drift * idx + (rand() - 0.5) * (s.drift ? 0.04 : 0.2), 0.05, 1);
              return {
                studentId: s.id, isAbsent: absent, obtained: absent ? null : Math.round(p * max * 2) / 2,
                feedback: p < 0.4 ? "Let's go over this topic together — see me during office hours." : p > 0.85 && rand() > 0.6 ? "Excellent work." : null,
              };
            }),
          },
        },
      });
    }
    if (ta.code === "CS501") {
      await prisma.assessment.create({
        data: { classId: ta.classId, subjectId: ta.subjectId, createdById: ta.teacherId, title: "Mid-Semester Examination", type: "MID_SEMESTER", date: utcDay(-1), maxMarks: 70 },
      });
    }
  }

  console.log("Assignments & submissions…");
  for (const ta of tas) {
    const brief = await storeText(`${ta.code}-brief.txt`, `Assignment brief for ${ta.code}.\nRead the instructions carefully.`, ta.teacher.id);
    const defs = [
      { title: "Case study write-up", off: -16, attach: brief.id },
      { title: "Problem set 2", off: -5, attach: null },
      { title: "Mini project proposal", off: 7, attach: null },
    ];
    for (const def of defs) {
      const a = await prisma.assignment.create({
        data: {
          classId: ta.classId, subjectId: ta.subjectId, createdById: ta.teacherId, title: def.title,
          description: `${def.title} for ${subjects[ta.code]!.name}. Submit a single PDF or document. Cite any sources you use.`,
          dueAt: at(def.off, 23), attachmentId: def.attach,
        },
      });
      for (const s of inClass(ta.classId)) {
        const pastDue = def.off < 0;
        const willSubmit = pastDue ? rand() < s.diligence : rand() < 0.3;
        if (!willSubmit) continue;
        const late = pastDue && rand() > 0.85;
        const submittedAt = !pastDue ? at(-1, 18) : late ? at(def.off + 1, 10) : at(def.off - 1, 20);
        const file = await storeText(`${slug(s.name)}-${def.title.replace(/\s+/g, "-").toLowerCase()}.txt`, `Submission by ${s.name} for "${def.title}".`, s.userId);
        const reviewed = def.off === -16 && rand() > 0.3;
        await prisma.submission.create({
          data: {
            assignmentId: a.id, studentId: s.id, fileId: file.id, submittedAt, isLate: late,
            status: reviewed ? "REVIEWED" : late ? "LATE" : "SUBMITTED",
            feedback: reviewed ? pick(["Clear structure and good references.", "Good start — expand the analysis section.", "Well argued. Watch the word limit next time."]) : null,
            reviewedAt: reviewed ? at(def.off + 3, 12) : null,
            reviewedById: reviewed ? ta.teacher.id : null,
          },
        });
      }
    }
  }

  console.log("Announcements & messages…");
  await prisma.announcement.create({
    data: { authorId: admin.id, title: "Mid-semester timetable published", body: "The mid-semester examination timetable is now on the notice board. Exams begin next Monday." },
  });
  for (const ta of tas.filter((t) => t.code === "CS501" || t.code === "IT301")) {
    await prisma.announcement.create({
      data: {
        authorId: ta.teacher.id, classId: ta.classId, subjectId: ta.subjectId, title: "Extra doubt-clearing session",
        body: "I'll hold a doubt-clearing session on Friday at 3 pm in Lab 2. Bring your questions on the last two units.",
        createdAt: at(-2, 10),
      },
    });
  }
  const priya = T(0);
  const rahul = students.find((s) => s.name === "Rahul Sharma")!;
  const convo = await prisma.conversation.create({ data: { teacherId: priya.id, studentId: rahul.userId } });
  await prisma.message.createMany({
    data: [
      { conversationId: convo.id, senderId: priya.id, body: "Hi Rahul, I noticed you've missed a few SEPM lectures. Is everything okay?", createdAt: at(-3, 11), readAt: at(-3, 18) },
      { conversationId: convo.id, senderId: rahul.userId, body: "Sorry ma'am, I was unwell last week. I'll catch up on the notes.", createdAt: at(-3, 19), readAt: at(-2, 9) },
      { conversationId: convo.id, senderId: priya.id, body: "Thanks for letting me know. Let's meet on Thursday after class to plan the case study.", createdAt: at(-2, 9) },
    ],
  });

  console.log("Evaluating warning rules…");
  const r = await evaluateProgress(inst.id);
  const rahulFlag = await prisma.progressFlag.findFirst({ where: { studentId: rahul.id, rule: { kind: "LOW_ATTENDANCE" } } });
  if (rahulFlag) {
    await prisma.progressFlag.update({
      where: { id: rahulFlag.id },
      data: { status: "IN_REVIEW", reviewedById: priya.id, reviewedAt: at(-2, 9), reviewNote: "Student reports illness. Monitoring." },
    });
    await prisma.intervention.create({
      data: {
        studentId: rahul.id, flagId: rahulFlag.id, recordedById: priya.id, type: "MESSAGE",
        notes: "Messaged Rahul about missed lectures; he was unwell. Meeting planned.", followUpDate: utcDay(2),
      },
    });
  }

  await prisma.notification.createMany({
    data: [
      { userId: rahul.userId, title: "Results published", body: "Quiz 2 results are now available.", link: "/student/results", createdAt: at(-4, 16) },
      { userId: rahul.userId, title: `Message from ${priya.name}`, body: "Let's meet on Thursday after class…", link: `/student/messages/${convo.id}`, createdAt: at(-2, 9) },
      { userId: priya.id, title: "Students need attention", body: `${r.created} new progress flags in your classes.`, link: "/teacher/progress" },
    ],
  });

  console.log(`\nSeeded ${students.length} students, ${teachers.length} teachers, ${r.created} progress flags.`);
  console.log(`Demo password for every account: ${PASSWORD}`);
  console.log(`  Admin:   admin@${DOMAIN}`);
  console.log(`  Teacher: priya.nair@${DOMAIN}`);
  console.log(`  Student: rahul.sharma@student.${DOMAIN}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

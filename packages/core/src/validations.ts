// Zod schemas shared by client forms (React Hook Form) and server actions.
// The server ALWAYS re-validates; client validation is only for fast feedback.
import { z } from "zod";

const trimmed = (max = 120) => z.string().trim().min(1, "Required").max(max);
const optionalText = (max = 120) =>
  z.string().trim().max(max).optional().transform((v) => (v ? v : undefined));
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date");
const optionalDate = z
  .string()
  .optional()
  .transform((v) => (v ? v : undefined))
  .pipe(isoDate.optional());
const id = z.string().min(1, "Select an option");
// Unicode letters allowed: names are international.
const personName = trimmed(100).regex(/^[\p{L}\p{M}' .-]+$/u, "Use letters, spaces, . ' or -");
const phone = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : undefined))
  .pipe(z.string().regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a valid phone number").optional());
const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email"));

export const password = z
  .string()
  .min(8, "At least 8 characters")
  .max(128)
  .regex(/[A-Za-z]/, "Include a letter")
  .regex(/[0-9]/, "Include a number");

export const loginSchema = z.object({
  email: email,
  password: z.string().min(1, "Enter your password"),
});

// Self sign-up: students and teachers only. Administrators are created by seed/admin.
export const signupSchema = z.object({
  name: personName,
  email: email,
  password: password,
  role: z.enum(["STUDENT", "TEACHER"], "Choose a role"),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: password,
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    path: ["newPassword"],
    message: "Choose a different password",
  });

export const studentSchema = z.object({
  name: personName,
  email: email,
  studentCode: trimmed(30),
  classId: optionalText(40),
  rollNumber: optionalText(20),
  dateOfBirth: optionalDate,
  phone,
  // Only on create; edits use the separate reset.
  password: password.optional().or(z.literal("").transform(() => undefined)),
});
export type StudentInput = z.input<typeof studentSchema>;

export const teacherSchema = z.object({
  name: personName,
  email: email,
  employeeCode: trimmed(30),
  department: trimmed(80),
  designation: trimmed(80),
  phone,
  password: password.optional().or(z.literal("").transform(() => undefined)),
});
export type TeacherInput = z.input<typeof teacherSchema>;

export const classSchema = z.object({
  name: trimmed(80),
  section: trimmed(10),
  academicYear: z.string().trim().regex(/^\d{4}-\d{2}$/, "Use the form 2026-27"),
});
export type ClassInput = z.input<typeof classSchema>;

export const subjectSchema = z.object({
  code: trimmed(20).transform((v) => v.toUpperCase()),
  name: trimmed(100),
});
export type SubjectInput = z.input<typeof subjectSchema>;

export const teachingAssignmentSchema = z.object({
  classId: id,
  subjectId: id,
  teacherId: id,
});

export const attendanceSchema = z.object({
  teachingAssignmentId: id,
  date: isoDate,
  records: z
    .array(z.object({ studentId: id, status: z.enum(["PRESENT", "ABSENT", "LATE"]) }))
    .min(1, "No students to mark"),
  reason: optionalText(300),
});
export type AttendanceInput = z.input<typeof attendanceSchema>;

export const assessmentTypes = [
  "QUIZ",
  "INTERNAL_TEST",
  "ASSIGNMENT",
  "PRACTICAL",
  "MID_SEMESTER",
  "OTHER",
] as const;

export const assessmentSchema = z.object({
  teachingAssignmentId: id,
  title: trimmed(120),
  type: z.enum(assessmentTypes),
  date: isoDate,
  maxMarks: z.coerce.number().positive("Must be more than 0").max(1000),
});
export type AssessmentInput = z.input<typeof assessmentSchema>;

export const marksSchema = z.object({
  assessmentId: id,
  marks: z.array(
    z.object({
      studentId: id,
      obtained: z.number().min(0, "Cannot be negative").nullable(),
      isAbsent: z.boolean(),
      feedback: optionalText(500),
    }),
  ),
  reason: optionalText(300),
});
export type MarksInput = z.input<typeof marksSchema>;

export const quizQuestionSchema = z.object({
  prompt: trimmed(300),
  options: z.array(trimmed(150)).min(2, "Add at least 2 options").max(6),
  answer: z.number().int().min(0),
}).refine((q) => q.answer < q.options.length, { path: ["answer"], message: "Pick the correct option" });
export type QuizQuestion = z.output<typeof quizQuestionSchema>;

// Quick MCQ quiz a teacher sets right after a class. One mark per question.
export const quizSchema = z.object({
  teachingAssignmentId: id,
  title: trimmed(120),
  date: isoDate,
  questions: z.array(quizQuestionSchema).min(1, "Add at least one question").max(30),
});
export type QuizInput = z.input<typeof quizSchema>;

export const quizAttemptSchema = z.object({
  assessmentId: id,
  answers: z.array(z.number().int().min(-1)), // -1 = skipped
});

export const assignmentSchema = z.object({
  teachingAssignmentId: id,
  title: trimmed(120),
  description: z.string().trim().min(1, "Required").max(5000),
  dueAt: z.string().min(1, "Required"), // datetime-local value
});

export const reviewSubmissionSchema = z.object({
  submissionId: id,
  feedback: z.string().trim().max(2000).optional(),
});

export const announcementSchema = z.object({
  teachingAssignmentId: optionalText(40), // empty = admin institution-wide
  title: trimmed(120),
  body: z.string().trim().min(1, "Required").max(5000),
});

export const messageSchema = z.object({
  conversationId: id,
  body: z.string().trim().min(1, "Write a message").max(4000),
});

export const startConversationSchema = z.object({
  otherUserId: id,
  body: z.string().trim().min(1, "Write a message").max(4000),
});

export const flagReviewSchema = z.object({
  flagId: id,
  status: z.enum(["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED"]),
  reviewNote: optionalText(1000),
});

export const interventionTypes = [
  "MEETING",
  "CALL",
  "MESSAGE",
  "PARENT_CONTACT",
  "REMEDIAL_CLASS",
  "OTHER",
] as const;

export const interventionSchema = z.object({
  studentId: id,
  flagId: optionalText(40),
  type: z.enum(interventionTypes),
  notes: z.string().trim().min(1, "Required").max(2000),
  followUpDate: optionalDate,
});

export const settingsSchema = z.object({
  name: trimmed(120),
  lowAttendanceThreshold: z.coerce.number().int().min(1).max(100),
  lateCountsAsPresent: z.boolean(),
  rules: z.array(
    z.object({
      id,
      threshold: z.coerce.number().min(0).max(100),
      isEnabled: z.boolean(),
    }),
  ),
});

# Product Requirements Document — Student–Teacher Connect

## 1. Problem definition

Teachers keep attendance registers, marks spreadsheets, assignment records and student messages in separate places. The data is fragmented, slow to keep up to date, and makes it hard to notice a student who is starting to struggle until it is too late. Students, meanwhile, have no single, transparent view of their own attendance, results and feedback.

## 2. Vision

A single web platform where administrators set up the institution, teachers run day-to-day classroom work, and students see their own academic picture — with transparent, teacher-reviewed early warnings that help staff offer support sooner.

## 3. Objectives

1. Replace paper/spreadsheet attendance and marks with one database-backed system.
2. Give every student a private, always-current view of their attendance, marks, assignments and feedback.
3. Surface students who may need support using explainable, configurable rules.
4. Keep an auditable record of sensitive changes (attendance edits, published-mark changes, account and settings changes).
5. Work well on phones first — most teachers and students use one.

## 4. Users and roles

| Role | Goal | Scope |
|---|---|---|
| Administrator | Set up and oversee the institution | All records within their institution |
| Teacher | Manage classes they teach | Only classes/subjects assigned to them (`TeachingAssignment`) |
| Student | Understand and act on their own progress | Only their own records |

## 5. Functional requirements

### FR-1 Authentication & accounts
- FR-1.1 Email + password sign-up (student / teacher) and login; JWT session cookie; passwords hashed with bcrypt (cost 12).
- FR-1.2 Role-based redirect after login; protected routes per role.
- FR-1.3 Accounts are created by administrators only (no self sign-up). A temporary password is shown once when none is entered.
- FR-1.4 Users can change their password; admins can reset a password and deactivate/reactivate accounts. Deactivation ends existing sessions immediately.
- FR-1.5 Role can never be changed through a profile update.

### FR-2 Administration
- FR-2.1 Create/edit/deactivate students and teachers; search and filter lists.
- FR-2.2 Create/edit/delete classes (name, section, academic year) and subjects (code, name).
- FR-2.3 Assign one teacher per (class, subject); enrol students into a class with a roll number unique within the class.
- FR-2.4 Institution dashboard: student/teacher/class/subject counts, overall attendance, average performance, submissions awaiting review, students needing attention; charts for attendance trend, class distribution, performance by subject, submission status; recent audit activity; quick actions.
- FR-2.5 Settings: institution name, low-attendance threshold (default 75%), late-attendance policy, warning-rule thresholds and on/off.

### FR-3 Attendance
- FR-3.1 Teacher selects class+subject and date, sees the roster, marks Present/Late/Absent (bulk “all present/absent”), reviews a summary, then submits.
- FR-3.2 One session per class+subject+date; opening an existing date edits it instead of duplicating.
- FR-3.3 Editing a recorded status requires a reason; every change is stored in `AttendanceAuditLog`.
- FR-3.4 Attendance % = attended ÷ conducted × 100. **Policy:** Late counts as attended by default (configurable).
- FR-3.5 History with date filters; student-wise summary (monthly via date range); subject-wise and student-wise views; low-attendance indicator.

### FR-4 Assessments & marks
- FR-4.1 Create assessment (title, type, date, maximum marks) for an assigned class+subject; edit while in draft.
- FR-4.2 Enter marks per student with validation (0 ≤ marks ≤ max, ≤ 2 decimals), mark absent, add per-student feedback; save as draft.
- FR-4.3 Publish after review (all students need marks or “absent”). Students are notified.
- FR-4.4 Changes after publishing require a reason and are written to `AuditLog`.
- FR-4.5 Class average, highest and lowest %. Percentage = obtained ÷ max × 100 (57/70 → 81.43%).
- FR-4.6 Students see only their own published marks and feedback.

### FR-5 Assignments
- FR-5.1 Teacher creates an assignment with instructions, due date/time and optional reference file.
- FR-5.2 Student uploads a file (PDF, Word, PowerPoint, text, ZIP, PNG, JPG; ≤ 10 MB); can resubmit until reviewed. Submissions after the deadline are marked Late.
- FR-5.3 Statuses: Not submitted (no row), Submitted, Late, Reviewed.
- FR-5.4 Teacher downloads submissions, marks them reviewed and gives feedback; student is notified.
- FR-5.5 Files are stored outside the web root and only served through an authorization-checked route.

### FR-6 Communication
- FR-6.1 Teachers publish class announcements; admins publish institution-wide notices; students see notices for their class and institution.
- FR-6.2 One message thread per teacher–student pair, only where the teacher teaches the student’s class. Read/unread status per message.
- FR-6.3 In-app notifications for new results, assignments, reviews, messages and announcements.

### FR-7 Progress monitoring & early warning
- FR-7.1 Indicators per student: attendance %, average mark %, assignment completion %, performance trend.
- FR-7.2 Configurable rules: low attendance, low average marks, N+ missing assignments, N consecutive declining assessments.
- FR-7.3 Rules run automatically after attendance is saved and marks are published, and on demand (“Run warning rules now”).
- FR-7.4 Each flag stores the rule, observed value and a plain-language explanation. Only staff change a flag’s status (Open → In review → Resolved/Dismissed) with notes.
- FR-7.5 Teachers record interventions (meeting, call, message, parent contact, remedial class) with notes and follow-up dates, and mark them done.
- FR-7.6 Students see their indicators and supportive suggestions — never a “flagged” label.

### FR-8 Reports
- FR-8.1 Reports: student attendance, subject-wise attendance, student performance, class performance, assignment completion, students requiring attention.
- FR-8.2 Filters: class, subject, student, date range. CSV export (formula-injection safe).

## 6. Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-1 Security | Server-side authorization on every page, action and route; Zod validation on every input; Prisma parameterized queries; httpOnly signed session cookie; secrets in env vars; security headers. |
| NFR-2 Privacy | Students can never read another student’s records; file downloads re-check ownership. |
| NFR-3 Accountability | Audit logs for attendance edits, published-mark edits, account, settings and flag-review changes. |
| NFR-4 Usability | Mobile-first; 44px touch targets on touch screens; safe-area aware; tables collapse to cards; WCAG 2.2 AA contrast; keyboard accessible; labelled forms; screen-reader tables behind charts. |
| NFR-5 Performance | Dashboards computed with a small number of batched queries; indexes on all foreign keys used for filtering. |
| NFR-6 Maintainability | Modular monolith; business rules in `@stc/core` (unit-tested), data access in services; typed end to end. |
| NFR-7 Portability | Storage behind an interface (local disk → S3); hosted PostgreSQL on Neon (no local database or Docker needed). |

## 7. Out of scope (v1)

Real-time chat, email/SMS delivery, parent accounts, timetable management, multiple lectures per subject per day, multi-institution admin UI, grade-point calculation.

## 8. Success criteria

The MVP acceptance flows in [USE_CASES.md](USE_CASES.md) pass with data persisted in PostgreSQL. See [TEST_PLAN.md](TEST_PLAN.md).

# Use Cases

```mermaid
flowchart LR
  A((Administrator))
  T((Teacher))
  S((Student))
  subgraph System[Student–Teacher Connect]
    UC1[Sign in / change password]
    UC2[Manage students & teachers]
    UC3[Manage classes, subjects & assignments of teachers]
    UC4[Configure thresholds & warning rules]
    UC5[View institution dashboard & reports]
    UC6[Take / edit attendance]
    UC7[Create assessment, enter & publish marks]
    UC8[Create assignment & review submissions]
    UC9[Publish announcement]
    UC10[Send / reply to messages]
    UC11[Review warning & record intervention]
    UC12[View own attendance, results & progress]
    UC13[Submit assignment]
  end
  A --- UC1 & UC2 & UC3 & UC4 & UC5 & UC9 & UC11
  T --- UC1 & UC6 & UC7 & UC8 & UC9 & UC10 & UC11
  S --- UC1 & UC10 & UC12 & UC13
```

## UC-01 Sign in
- **Actor:** Any user. **Pre:** Account exists and is active.
- **Main flow:** User enters email and password → system verifies the bcrypt hash → creates a signed httpOnly session cookie → redirects to the role home (`/admin`, `/teacher`, `/student`).
- **Alternatives:** Wrong credentials → generic “Email or password is incorrect” (no account enumeration). Deactivated → told to contact the administrator. Session for a since-deactivated account → cookie cleared, “session has ended”.

## UC-02 Create a student
- **Actor:** Administrator.
- **Main flow:** Students → Add student → enter name, email, Student ID, class, roll number (optional DOB, phone, initial password) → Create. System validates, creates `User` + `StudentProfile`, writes an audit entry and shows a one-time temporary password.
- **Alternatives:** Duplicate email / Student ID / roll number within class → field-specific message; nothing saved.

## UC-03 Set up a class
- **Actor:** Administrator.
- **Main flow:** Classes → New class (name, section, year) → open the class → assign subject + teacher → enrol students (by choosing the class on each student).
- **Rule:** One teacher per class+subject; re-assigning replaces the teacher.

## UC-04 Take attendance
- **Actor:** Teacher. **Pre:** Teacher is assigned to the class+subject.
- **Main flow:** Attendance (or dashboard tile) → choose class+subject and date → roster defaults to Present → mark Late/Absent (or bulk) → Review → Confirm & submit. Warning rules re-evaluate for the class.
- **Alternatives:** Date already has a session → opens it in edit mode. Future date → refused.

## UC-05 Edit attendance
- **Main flow:** Open a past session → change statuses → enter reason → confirm. Each change writes an `AttendanceAuditLog` row shown under “Change history”.

## UC-06 Assess and publish marks
- **Actor:** Teacher.
- **Main flow:** Assessments → New → title/type/date/max → enter marks (live %) and optional feedback → Save draft → Publish (confirmation). Students are notified; rules re-evaluate.
- **Alternatives:** Marks above max / negative → inline error, publish disabled. Missing marks → publish blocked. Editing after publish → reason required, `AuditLog` written.

## UC-07 Assignment lifecycle
- **Teacher:** New assignment (instructions, due, optional file) → students notified.
- **Student:** Opens assignment → uploads file → status Submitted (or Late after due) → may resubmit until reviewed.
- **Teacher:** Opens assignment → downloads file → writes feedback → Mark reviewed → student notified and sees feedback.
- **Exceptions:** Wrong type / > 10 MB → rejected server-side. Other students/teachers requesting the file → 404.

## UC-08 Communicate
- **Teacher:** Announcements → choose class → publish. Messages → choose student → send.
- **Student:** Messages → choose one of their class’s teachers → send; reply in thread. Opening a thread marks incoming messages read.

## UC-09 Progress monitoring (early warning)
- **Trigger:** Attendance saved, marks published, or “Run warning rules now”.
- **Main flow:**
  1. System computes indicators for affected students.
  2. Each enabled rule is evaluated; a triggered rule creates a flag (or refreshes the open one) with the observed value and a plain explanation.
  3. Teacher opens Student progress → sees the flag and the reason → reviews the student’s charts.
  4. Teacher records an intervention (e.g. meeting, follow-up date) → flag moves to In review.
  5. Later the teacher sets Resolved/Dismissed with a note → audit entry → dashboards update.
- **Principle:** The system never closes a flag or takes action on its own.

## UC-10 Reports
- **Actor:** Administrator. Reports → choose type → filter by class/subject/student/date → view → Export CSV.

## MVP acceptance flows

| Flow | Steps | Covered by |
|---|---|---|
| Admin | Log in, create teacher, student, class, subject, assign, view dashboard | UC-01..03, dashboard |
| Teacher | Log in, view class, mark attendance, create assessment, enter & publish marks, create assignment, review submission, feedback, review progress | UC-04..09 |
| Student | Log in, dashboard, attendance, published marks, view & submit assignment, read feedback, announcements, progress | UC-07, UC-08, student pages |
| Progress | Data collected → rule evaluated → flag generated → teacher reviews → follow-up recorded → dashboard reflects status | UC-09 |

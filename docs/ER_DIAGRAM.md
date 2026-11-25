# ER Diagram

Source of truth: [`packages/db/prisma/schema.prisma`](../packages/db/prisma/schema.prisma). Initial migration: `packages/db/prisma/migrations/*_init`.

```mermaid
erDiagram
    Institution ||--o{ User : has
    Institution ||--o{ Class : has
    Institution ||--o{ Subject : has
    Institution ||--o{ WarningRule : configures

    User ||--o| StudentProfile : "is (role=STUDENT)"
    User ||--o| TeacherProfile : "is (role=TEACHER)"

    Class ||--o{ StudentProfile : enrolls
    TeacherProfile ||--o{ TeachingAssignment : teaches
    Class ||--o{ TeachingAssignment : ""
    Subject ||--o{ TeachingAssignment : ""

    Class ||--o{ AttendanceSession : ""
    Subject ||--o{ AttendanceSession : ""
    AttendanceSession ||--o{ AttendanceRecord : contains
    StudentProfile ||--o{ AttendanceRecord : ""
    AttendanceRecord ||--o{ AttendanceAuditLog : "changes"

    Class ||--o{ Assessment : ""
    Subject ||--o{ Assessment : ""
    Assessment ||--o{ Mark : ""
    StudentProfile ||--o{ Mark : ""

    Class ||--o{ Assignment : ""
    Subject ||--o{ Assignment : ""
    Assignment ||--o{ Submission : ""
    StudentProfile ||--o{ Submission : ""
    StoredFile ||--o{ Submission : file
    StoredFile ||--o{ Assignment : attachment

    User ||--o{ Announcement : writes
    Class ||--o{ Announcement : "targets"
    User ||--o{ Conversation : "teacher side"
    User ||--o{ Conversation : "student side"
    Conversation ||--o{ Message : ""

    WarningRule ||--o{ ProgressFlag : triggers
    StudentProfile ||--o{ ProgressFlag : ""
    ProgressFlag ||--o{ Intervention : "followed up by"
    StudentProfile ||--o{ Intervention : ""

    User ||--o{ Notification : receives
    User ||--o{ AuditLog : "acts in"

    User {
        string id PK
        string email UK
        string passwordHash
        Role role
        bool isActive
    }
    StudentProfile {
        string id PK
        string userId FK,UK
        string studentCode UK
        string classId FK
        string rollNumber "UK with classId"
    }
    TeacherProfile {
        string id PK
        string userId FK,UK
        string employeeCode UK
        string department
        string designation
    }
    Class {
        string id PK
        string name
        string section
        string academicYear
    }
    Subject {
        string id PK
        string code "UK per institution"
        string name
    }
    TeachingAssignment {
        string teacherId FK
        string classId FK "UK with subjectId"
        string subjectId FK
    }
    AttendanceSession {
        string classId FK "UK class+subject+date"
        string subjectId FK
        date date
    }
    AttendanceRecord {
        string sessionId FK "UK with studentId"
        string studentId FK
        AttendanceStatus status
    }
    Assessment {
        AssessmentType type
        decimal maxMarks "6,2"
        AssessmentStatus status
    }
    Mark {
        decimal obtained "6,2 nullable"
        bool isAbsent
        string feedback
    }
    Submission {
        datetime submittedAt
        bool isLate
        SubmissionStatus status
        string feedback
    }
    WarningRule {
        WarningRuleKind kind "UK per institution"
        decimal threshold
        bool isEnabled
    }
    ProgressFlag {
        decimal observedValue
        string explanation
        FlagStatus status
    }
    Intervention {
        InterventionType type
        string notes
        date followUpDate
    }
```

## Major relationships

| Relationship | Rule |
|---|---|
| User → profile | One role per user. Students and teachers each have exactly one profile (1:1, unique `userId`). Admins have none. |
| Student → Class | Enrollment is `StudentProfile.classId` (one active class/section). `@@unique([classId, rollNumber])` prevents duplicate roll numbers within a class. |
| TeachingAssignment | One teacher owns each (class, subject) pair. **All teacher authorization derives from this table.** |
| AttendanceSession | Unique per (class, subject, date) — no duplicate sessions. Records are unique per (session, student). Every status change writes an `AttendanceAuditLog`. |
| Assessment → Mark | Marks unique per (assessment, student). `obtained` is `Decimal(6,2)`; null + `isAbsent` for absentees. Edits after publish are written to `AuditLog`. |
| Assignment → Submission | One submission per (assignment, student). "Not submitted" = no row. File bytes live in storage; `StoredFile` holds metadata only. |
| Conversation | Exactly one thread per teacher–student pair. Receiver = other participant; `Message.readAt` tracks read status. |
| WarningRule → ProgressFlag → Intervention | A rule evaluation creates a flag with a plain-language `explanation` and the observed value. Teachers review it (`status`, `reviewNote`) and log interventions with follow-up dates. |

## Design decisions

- **Folded tables.** `Enrollment` → `StudentProfile.classId/rollNumber`; `StudentFeedback` → `Mark.feedback`; `SubmissionFeedback` → `Submission.feedback`. Each had a strict 1:1 with its parent, so a separate table added joins with no gain.
- **No `ProgressSnapshot` table.** Indicators (attendance %, average %, completion %) are computed from source rows on demand; storing them would duplicate data that can go stale. Add a snapshot table only if trend history across terms is needed.
- **Percentages are never stored.** They are derived by `@stc/core` calculations from counts and `Decimal` marks.
- **Multi-institution ready, single-institution in practice.** Top-level rows carry `institutionId`; the seed creates one institution.
- **Late attendance policy.** `Institution.lateCountsAsPresent` (default `true`): LATE counts as attended in the percentage but is shown separately in history.

# Architecture

A modular monolith in a Turborepo + pnpm workspace. One deployable Next.js app; business logic and data access live in workspace packages so they can be tested without the UI.

```mermaid
flowchart LR
  Browser -->|HTTPS| Web["apps/web<br/>Next.js 16 App Router"]
  subgraph Web
    Proxy["proxy.ts<br/>optimistic session redirect"] --> Pages["Server Components<br/>(admin / teacher / student)"]
    Pages --> Actions["Server Actions + Route Handlers<br/>Zod validation"]
    Actions --> Services["services/*<br/>authorization + business rules"]
    Pages --> Services
  end
  Services --> Core["@stc/core<br/>calculations, schemas"]
  Services --> DB["@stc/db<br/>Prisma client"]
  DB --> PG[(PostgreSQL)]
  Services --> Storage["lib/storage<br/>local dir → S3 later"]
```

## Workspace layout

```
apps/
  web/                      Next.js app (UI, routes, server actions, services)
    src/app/
      login                 sign-in
      signup                self sign-up (student / teacher)
      auth/signout          clears an invalid session
      admin/…               admin area      (role = ADMIN)
      teacher/…             teacher area    (role = TEACHER)
      student/…             student area    (role = STUDENT)
      api/files/[id]        authorized file download
      api/reports           CSV export (admin)
    src/components/ui       shadcn/ui primitives
    src/components/layout   app shell: sidebar, mobile drawer, bottom nav
    src/lib/auth            session (jose-signed httpOnly cookie), requireRole/assertRole, bcrypt
    src/lib/action.ts       runAction(): Zod-validate → run → safe error messages
    src/lib/storage.ts      storage interface + local disk driver (S3-ready), type/size validation
    src/actions             server actions per domain (auth, admin, teaching, communication, progress)
    src/services            access (teacher/student scope), progress, stats, report, student, audit
    scripts/seed.ts         demo data (reuses progress.service to raise real flags)
packages/
  db/                       Prisma schema, migrations, seed, generated client
  core/                     pure calculations + shared Zod schemas (unit-tested with Vitest)
```

## Authorization layers

1. `proxy.ts` — optimistic: no/invalid cookie → login; wrong area → own area.
2. Layout + every page call `requireRole()` / `requireTeacher()` / `requireStudent()`, which re-load the user from the DB (inactive → session cleared).
3. Every server action calls `assertRole()` and then a scope check (`assertTeachingAssignment`, `assertTeaches`, `assertTeacherCanSeeStudent`, or `studentId === me`).
4. Queries are always filtered by the caller's scope (institution, teaching assignments, or own `studentId`).

Route groups use real path prefixes (`/admin`, `/teacher`, `/student`) rather than `(admin)` groups, so each role's URLs never collide and `proxy.ts` can match by prefix.

## Key decisions

| Decision | Why |
|---|---|
| **Turborepo + pnpm** | Task caching and ordering (`prisma generate` before typecheck/build), clean package boundaries. |
| **Next.js 16, `cacheComponents` off** | Nearly every page is per-user and request-time. Classic dynamic rendering is simpler to reason about for this app than Cache Components' Suspense-everywhere model. |
| **Own session layer (jose JWT in httpOnly cookie + bcrypt)** instead of Auth.js | Only email/password login is needed. Auth.js v5 is still beta; the Next.js-documented stateless-session pattern is ~80 lines, has no beta dependency and is easy to explain in a viva. Session holds only `userId` + `role`; the user is re-loaded from the DB on every request so deactivation takes effect immediately. |
| **Prisma 7 + `@prisma/adapter-pg`** | Current stable Prisma; driver adapter is the v7 default. |
| **Services own authorization** | Every service function takes the current user and checks role/assignment before touching data. Hiding buttons is UX, not security. |
| **Light theme by default** | Spec requirement. Dark tokens exist behind `data-theme="dark"` for an optional toggle. |

## Routes

### Public
| Route | Purpose |
|---|---|
| `/` | Landing |
| `/login` | Sign in; redirects to role home |
| `/signup` | Create a student or teacher account, then sign in |

### Admin (`/admin`)
| Route | Purpose |
|---|---|
| `/admin` | Overview: KPIs + charts + quick actions |
| `/admin/students`, `/admin/students/new`, `/admin/students/[id]` | Student CRUD, deactivate, enroll |
| `/admin/teachers`, `/admin/teachers/new`, `/admin/teachers/[id]` | Teacher CRUD, deactivate |
| `/admin/classes`, `/admin/classes/[id]` | Classes/sections, enrolled students, teaching assignments |
| `/admin/subjects` | Subjects |
| `/admin/attendance` | Institution attendance statistics |
| `/admin/assessments` | Performance overview |
| `/admin/assignments` | Submission statistics |
| `/admin/progress`, `/admin/progress/[studentId]` | All open flags, student progress |
| `/admin/announcements` | Institution-wide notices |
| `/admin/account` | Password |
| `/admin/reports` | Filterable reports + CSV |
| `/admin/settings` | Institution settings, warning rules |

### Teacher (`/teacher`)
| Route | Purpose |
|---|---|
| `/teacher` | Dashboard |
| `/teacher/classes`, `/teacher/classes/[teachingAssignmentId]` | Assigned classes, roster with indicators, class analytics |
| `/teacher/attendance`, `/teacher/attendance/take`, `/teacher/attendance/[sessionId]` | History, mark, edit with reason |
| `/teacher/assessments`, `/new`, `/[id]` | Create, enter marks, publish |
| `/teacher/assignments`, `/new`, `/[id]` | Create, view/download submissions, review |
| `/teacher/announcements` | Publish class announcements |
| `/teacher/messages`, `/teacher/messages/[conversationId]` | Threads |
| `/teacher/progress`, `/teacher/progress/[studentId]` | Flags, student progress, interventions |
| `/teacher/account` | Profile + password |

### Student (`/student`)
| Route | Purpose |
|---|---|
| `/student` | My dashboard |
| `/student/attendance` | Overall, subject-wise, history |
| `/student/results` | Published marks + feedback |
| `/student/assignments`, `/student/assignments/[id]` | List, submit, feedback |
| `/student/announcements` | Class notices |
| `/student/messages`, `/student/messages/[conversationId]` | Threads with own teachers |
| `/student/progress` | Own indicators and trend |
| `/student/profile` | Profile + change password |

## Mobile-first shell

- **< 768px:** top bar + bottom tab bar (4 most-used destinations + "More" drawer). Bottom bar and top bar pad by `env(safe-area-inset-*)`; `html { scroll-padding-bottom }` keeps focused fields clear of the bar.
- **≥ 768px:** collapsible sidebar + top bar with profile/notification menu.
- Tables collapse into labelled cards inside narrow containers; wide tables scroll inside a focusable `role="region"`.
- Touch targets grow to 44px under `(pointer: coarse)`.

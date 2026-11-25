# Project Plan

## Phases

- [x] **Phase 1 — Setup**
  - [x] Turborepo + pnpm workspace (`apps/web`, `packages/db`, `packages/core`)
  - [x] Next.js 16, TypeScript, Tailwind v4, shadcn/ui (Base UI), Lucide
  - [x] Docker Compose PostgreSQL 17
  - [x] Prisma 7 schema + initial migration (23 tables)
  - [x] `@stc/core` calculations with unit tests
  - [x] Sage design tokens, mobile-first base styles, landing page
- [x] **Phase 2 — Auth & seed**: session layer, login/logout, role redirect, `proxy.ts`, permission guards, password change, seed (admin, teachers, students, classes, subjects, sample data)
- [x] **Phase 3 — Admin**: app shell (sidebar / drawer / bottom nav), students, teachers, classes, subjects, teaching assignments, enrollment, overview dashboard
- [x] **Phase 4 — Teacher core**: assigned classes, roster, attendance (bulk + edit + audit), assessments + marks + publish
- [x] **Phase 5 — Student core**: dashboard, attendance, results, feedback, profile
- [x] **Phase 6 — Assignments & communication**: storage layer, uploads, submissions, review, announcements, messaging
- [x] **Phase 7 — Progress monitoring**: rule evaluation, flags, review, interventions, dashboards
- [x] **Phase 8 — Reports & polish**: analytics charts, CSV export, loading/empty/error states, security review, tests
- [x] **Phase 9 — Finalization**: role-permission verification, end-to-end flows, README, demo + deployment docs, PRD / USE_CASES / TEST_PLAN

## Risks

| Risk | Mitigation |
|---|---|
| Next.js 16 / Prisma 7 APIs differ from older tutorials | Follow bundled docs in `node_modules/next/dist/docs`; pin versions. |
| Authorization gaps (teacher reading another class) | Single guard layer in services keyed on `TeachingAssignment`; tests per role. |
| File uploads exposing private files | Files stored outside `public/`, served only via an authorized route handler. Type + size validated server-side. |
| Warning rules read as judgments about students | Every flag stores the rule, observed value and plain explanation; only teachers change its status. |
| Scope creep | MVP acceptance flows first; real-time chat, email, multi-institution UI are out of scope. |

## Status

All nine phases are complete. Verification evidence is in [TEST_PLAN.md](TEST_PLAN.md).

## Possible next steps

- Playwright end-to-end suite in CI.
- S3-compatible storage driver (`lib/storage.ts` already isolates it).
- Email notifications; parent accounts; multiple lectures per day.
- Background job for rule evaluation at larger scale.
- Optional dark-mode toggle (dark tokens already defined behind `data-theme="dark"`).

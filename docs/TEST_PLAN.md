# Test Plan

## Strategy

| Level | What | How |
|---|---|---|
| Unit | Calculations, rule engine, validation schemas (`@stc/core`) | Vitest — `pnpm test` |
| Static | Types and lint across the monorepo | `pnpm typecheck`, `pnpm lint` |
| Build | Production compile of every route | `pnpm build` |
| Route smoke | Every page per role returns 200 with no server error | curl with a session per role against the seeded DB |
| Authorization | Cross-role and cross-record access is refused | curl matrix (below) |
| End-to-end | MVP flows performed in a browser at phone, tablet and desktop widths | Manual, against `pnpm db:seed` data |

Run everything:

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

## Unit tests (automated)

| Suite | Cases |
|---|---|
| `calculations.test.ts` | Attendance % with no sessions = null; Late counted as present by default (75%); Late excluded by policy (50%); rounding 66.67; mark % 57/70 = 81.43; non-positive max rejected; average; decline detection true/false/insufficient data |
| `rules.test.ts` | Healthy student → no flags; all four rules fire with observed values in the explanation; no-data and disabled rules don't fire; exactly-at-threshold does not fire |
| `validations.test.ts` | Unicode names accepted & email normalised; invalid academic year rejected; negative marks rejected |

Result at time of writing: **15 / 15 passing.**

## Authorization matrix (verified)

| Request | Expected | Result |
|---|---|---|
| Student → `/admin`, `/teacher` | Redirect to own area | 307 ✔ |
| Teacher → `/admin/students`, `/student` | Redirect | 307 ✔ |
| Student → `/api/reports` | 403 | 403 ✔ |
| Anonymous → `/student` | Redirect to login | 307 ✔ |
| Tampered session cookie | Redirect to login | 307 ✔ |
| Deactivated user with a still-valid cookie | Cookie cleared → `/login?error=ended` (no loop) | ✔ |
| Submission file — owner / subject teacher / admin | 200 | ✔ |
| Submission file — classmate / other subject's teacher | 404 | ✔ |
| Submission file — anonymous | 401 | ✔ |
| `/uploads/<file>` direct | 404 (not public) | ✔ |

## End-to-end scenarios (verified manually)

| # | Scenario | Expected | Result |
|---|---|---|---|
| E1 | Admin signs in | Overview with KPIs and 4 charts from DB | ✔ |
| E2 | Admin adds subject `cs505` | Saved as `CS505` | ✔ |
| E3 | Admin adds duplicate subject `CS501` | “A subject with this code already exists.” | ✔ |
| E4 | Admin creates student with an existing roll no. in the class | “This roll number is already taken…” | ✔ |
| E5 | Admin creates student with blank password | Created; temporary password shown once | ✔ |
| E6 | Teacher takes attendance: 1 absent, 1 late | Summary 10/1/1; session saved; redirected to session | ✔ |
| E7 | Teacher edits a status without reason | Confirm disabled until a reason is entered | ✔ |
| E8 | Teacher edits with reason | Change history shows from → to, reason, teacher, time | ✔ |
| E9 | Teacher enters 75 when max is 70 | Inline “Max 70”, publish disabled | ✔ |
| E10 | Teacher publishes Mid-Sem | Status Published; avg/high/low; 12 student notifications; rules re-run → new “declining performance” flag | ✔ |
| E11 | Student dashboard | Low-attendance banner, indicators, upcoming work | ✔ |
| E12 | Student submits `proposal.txt` | Status Submitted, timestamp, download link | ✔ |
| E13 | Student uploads `virus.exe` | “Unsupported file type…” | ✔ |
| E14 | Teacher reviews submission with feedback | Status Reviewed; student notified | ✔ |
| E15 | Teacher records intervention linked to a flag | Listed with author/time; flag → In review | ✔ |
| E16 | Teacher resolves the flag with a note | Status Resolved; `flag.review` audit entry | ✔ |
| E17 | Admin exports “Students requiring attention” CSV | UTF-8 CSV with explanations | ✔ |
| E18 | All 56 role routes | HTTP 200, no server errors | ✔ |

## Responsive / accessibility checks

- Phone (375 px): bottom tab bar + “More” sheet; tables render as labelled cards; 44 px touch targets; safe-area padding.
- Tablet (768 px) and desktop: collapsible sidebar (state remembered server-side, no flash).
- Charts have visually hidden data tables; icon buttons have accessible names; current page uses `aria-current`; status is never color-only (badges have text; low values add “↓” plus screen-reader text).

## Known limitations

- No automated browser (Playwright) suite yet — E-scenarios are manual. Add Playwright when the team has CI.
- One attendance session per class/subject/day by design.
- Rule evaluation is synchronous on save; fine for a single institution, move to a background job for thousands of students.

# Student–Teacher Connect

Centralized academic management and student progress monitoring for administrators, teachers and students — attendance, assessments, assignments, messaging, explainable early-warning flags and reports, in one mobile-first web app.

**Stack:** Turborepo · pnpm · Next.js 16 (App Router, Server Actions) · WebSockets (`ws`) · React 19 · TypeScript · Tailwind CSS v4 · shadcn/ui (Base UI) · Recharts · React Hook Form · Zod · PostgreSQL ([Neon](https://neon.tech)) · Prisma 7 · Vitest

## Quick start (local demo)

Requirements: Node.js 22+, pnpm 11, a free [Neon](https://console.neon.tech) Postgres database.

```bash
pnpm install
cp .env.example .env
```

In `.env` set:

- `DATABASE_URL` — your Neon connection string (Neon console → Connect; keep `?sslmode=require`)
- `SESSION_SECRET` — run `openssl rand -base64 32`

Then:

```bash
ln -sf ../../.env packages/db/.env && ln -sf ../../.env apps/web/.env
pnpm db:migrate     # apply migrations to Neon
pnpm db:seed        # optional: demo institution (wipes existing data)
pnpm dev            # http://localhost:3000
```

### Sign up / sign in

Open `/signup` to create a **student** or **teacher** account (name, email, password); you are signed in straight away. `/login` signs in with email + password. The session is a signed JWT (HS256, `jose`) in an httpOnly `stc_session` cookie, valid for 8 hours; passwords are hashed with bcrypt. Administrator accounts can't self-register: use the seed or promote a user in Prisma Studio. New sign-ups get a placeholder Student/Teacher ID and no class; an administrator assigns those.

### Demo accounts

Every seeded account uses the password in `SEED_PASSWORD` (default `Demo@12345`).

| Role | Email | What to look at |
|---|---|---|
| Administrator | `admin@stconnect.test` | Overview, Reports, Settings, Progress |
| Teacher | `priya.nair@stconnect.test` | Take attendance → **Create quiz** on that class, live quiz “SDLC & estimation” (per-question % correct, Close & publish), Mid-Semester draft, messages with students |
| Student | `rahul.sharma@student.stconnect.test` | “Quiz open” banner → take the quiz (auto-graded), low-attendance banner, unread messages from teachers, results |

Other teachers: `arjun.mehta@`, `sneha.kulkarni@`, `rohan.desai@`, `farah.khan@stconnect.test`. Students follow `first.last@student.stconnect.test` (e.g. `kunal.verma@…` shows declining performance, `sana.qureshi@…` low marks).

## Post-class quizzes

After taking attendance, a teacher can send a quick multiple-choice quiz on that lecture. Students answer on the **Quizzes** page (one attempt, graded instantly, correct answers shown after submitting). A quiz is an ordinary `QUIZ` assessment with questions attached, so its marks flow into results, averages, reports and warning rules. **Close quiz & publish** marks non-attempts absent and releases results.

**AI from slides (optional):** set `GEMINI_API_KEY` and/or `GROQ_API_KEY` in `.env` (Gemini is tried first, Groq is the fallback). The quiz builder then shows *Generate from your lecture slides*: upload a `.pptx` (slide text and speaker notes are read on the server) and the model drafts MCQs into the editor. The teacher reviews and edits every question before publishing; model output is validated and never published directly.

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Run the web app + WebSocket server (generates the Prisma client first) |
| `pnpm build` / `pnpm --filter @stc/web start` | Production build / serve |
| `pnpm typecheck` · `pnpm lint` · `pnpm test` | Checks across all packages |
| `pnpm db:migrate` | Create/apply migrations (dev) |
| `pnpm db:seed` | Reset to demo data (refuses when `NODE_ENV=production`) |
| `pnpm db:studio` | Prisma Studio |
| `pnpm --filter @stc/web smoke [url]` | Sign in as each demo role and load every page (needs seeded data and a running server) |

## Real-time updates

`pnpm dev` / `pnpm start` run `apps/web/server.ts`: Next.js plus a WebSocket endpoint at `/ws`.

- The socket is authenticated with the same `stc_session` cookie (cross-origin handshakes are rejected) and heartbeats every 30 s.
- Every notification (new message, announcement, assignment, published results, assignment feedback) is pushed to the recipient's open tabs: the page re-renders in place and a toast appears.
- Chats update live, including **Sent → Read** receipts when the other person opens the thread.
- The browser reconnects with backoff and refreshes on reconnect so nothing is missed.

The hub is in-process, so run a **single** server instance (or add Redis / Postgres `LISTEN/NOTIFY` fan-out before scaling out). Hosts that only run plain `next start` or serverless functions won't have `/ws`; the app still works, just without live push.

## Repository layout

```
apps/web        Next.js app: pages, server actions, services, UI, seed script
packages/db     Prisma schema, migrations, generated client
packages/core   Pure calculations, warning-rule engine, Zod schemas (unit-tested)
docs/           PRD, architecture, ER diagram, use cases, test plan, project plan
```

## Policies

- **Attendance %** = attended ÷ conducted × 100. LATE counts as attended by default (configurable in Settings).
- **Low-attendance threshold:** per institution, default 75%.
- **Mark %** = obtained ÷ maximum × 100, rounded to 2 decimals (57/70 → 81.43%).
- **Early warnings** explain which rule fired and the observed value. They never change a student's status; teachers review every flag.

## Deployment

1. Create a Neon database and set `DATABASE_URL`, a strong `SESSION_SECRET` (32+ chars) and `UPLOAD_DIR` (a persistent volume path).
2. `pnpm install --frozen-lockfile && pnpm --filter @stc/db run deploy && pnpm build`
3. `pnpm --filter @stc/web start` (sets `NODE_ENV=production`; `PORT` defaults to 3000) behind HTTPS. Your proxy must forward WebSocket upgrades on `/ws` (nginx: `proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade";`). Session cookies are `Secure` in production.
4. Create the first institution and administrator with a one-off script or Prisma Studio (do **not** run the demo seed in production).

### Render (one click)

`render.yaml` is a Render Blueprint: Dashboard → **New → Blueprint** → pick this repo. It runs `server.ts` as a long-running service, so `/ws` live updates work. Enter `DATABASE_URL` (Neon) and `BLOB_READ_WRITE_TOKEN` when asked; `SESSION_SECRET` is generated. Render's free disk is wiped on restart, so uploads go to a **private Vercel Blob store** whenever `BLOB_READ_WRITE_TOKEN` is set (create one at vercel.com → Storage → Blob, access: Private). The free plan sleeps after 15 idle minutes; the first request then takes ~1 minute.

Serverless hosts (e.g. Vercel) can't run `/ws`; the app still works there without live push.

## Documentation

- [Product requirements](docs/PRD.md)
- [Architecture, routes & authorization](docs/ARCHITECTURE.md)
- [ER diagram](docs/ER_DIAGRAM.md)
- [Use cases](docs/USE_CASES.md)
- [Test plan & results](docs/TEST_PLAN.md)
- [Project plan](docs/PROJECT_PLAN.md)

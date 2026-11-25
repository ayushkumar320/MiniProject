# Student–Teacher Connect

Centralized academic management and student progress monitoring for administrators, teachers and students — attendance, assessments, assignments, messaging, explainable early-warning flags and reports, in one mobile-first web app.

**Stack:** Turborepo · pnpm · Next.js 16 (App Router, Server Actions) · React 19 · TypeScript · Tailwind CSS v4 · shadcn/ui (Base UI) · Recharts · React Hook Form · Zod · PostgreSQL 17 · Prisma 7 · Vitest

## Quick start (local demo)

Requirements: Node.js 22+, pnpm 11, Docker.

```bash
pnpm install
cp .env.example .env
```

Set `SESSION_SECRET` in `.env` (run `openssl rand -base64 32`), then:

```bash
ln -sf ../../.env packages/db/.env && ln -sf ../../.env apps/web/.env
pnpm db:up          # PostgreSQL in Docker
pnpm db:migrate     # apply migrations
pnpm db:seed        # demo institution (wipes existing data)
pnpm dev            # http://localhost:3000
```

### Demo accounts

Every seeded account uses the password in `SEED_PASSWORD` (default `Demo@12345`).

| Role | Email | What to look at |
|---|---|---|
| Administrator | `admin@stconnect.test` | Overview, Reports, Settings, Progress |
| Teacher | `priya.nair@stconnect.test` | Take attendance, Mid-Semester draft (enter & publish marks), Student progress |
| Student | `rahul.sharma@student.stconnect.test` | Low-attendance banner, results, submit “Mini project proposal” |

Other teachers: `arjun.mehta@`, `sneha.kulkarni@`, `rohan.desai@`, `farah.khan@stconnect.test`. Students follow `first.last@student.stconnect.test` (e.g. `kunal.verma@…` shows declining performance, `sana.qureshi@…` low marks).

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Run the web app (generates the Prisma client first) |
| `pnpm build` / `pnpm --filter @stc/web start` | Production build / serve |
| `pnpm typecheck` · `pnpm lint` · `pnpm test` | Checks across all packages |
| `pnpm db:up` / `db:down` | Start / stop PostgreSQL |
| `pnpm db:migrate` | Create/apply migrations (dev) |
| `pnpm db:seed` | Reset to demo data (refuses when `NODE_ENV=production`) |
| `pnpm db:studio` | Prisma Studio |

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

1. Provision PostgreSQL and set `DATABASE_URL`, a strong `SESSION_SECRET` (32+ chars) and `UPLOAD_DIR` (a persistent volume path).
2. `pnpm install --frozen-lockfile && pnpm --filter @stc/db run deploy && pnpm build`
3. `NODE_ENV=production pnpm --filter @stc/web start` behind HTTPS (session cookies are `Secure` in production).
4. Create the first institution and administrator with a one-off script or Prisma Studio (do **not** run the demo seed in production).

Serverless hosts need an object-storage driver for uploads — implement the `StorageDriver` interface in `apps/web/src/lib/storage.ts`.

## Documentation

- [Product requirements](docs/PRD.md)
- [Architecture, routes & authorization](docs/ARCHITECTURE.md)
- [ER diagram](docs/ER_DIAGRAM.md)
- [Use cases](docs/USE_CASES.md)
- [Test plan & results](docs/TEST_PLAN.md)
- [Project plan](docs/PROJECT_PLAN.md)

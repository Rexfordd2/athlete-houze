# Athlete Houze — AI Growth Staff for the Modern Athlete

MVP for Athlete Houze: prove one narrow athlete growth workflow (assess → passport → proof → share → validate demand) while showing the full future-state ecosystem through a static mockup.

**Trust promise:** Momentum, not magic.

Public MVP routes render **without `DATABASE_URL`**. DB-backed command center routes (`/dashboard`, pilot/GTM proof) still require Postgres when configured.

## Stack

- Next.js 16 (App Router) · React 19 · TypeScript
- Tailwind CSS 4 · Framer Motion · Drizzle ORM · Postgres
- Deployed via [OpenNext Cloudflare](https://opennext.js.org/cloudflare) (`@opennextjs/cloudflare`)

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

For dashboard demo data, configure `.env.local` (see `.env.example`):

```env
DATABASE_URL=postgresql://...
DEMO_ATHLETE_ID=00000000-0000-4000-8000-000000000001
AI_PROVIDER=mock
```

`AI_PROVIDER=mock` runs deterministic agent stubs without an API key.

## Quality gates

Run before shipping changes:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

Optional with database:

```bash
npm run demo:smoke
npm run predeploy:check
npm run launch:check
npm run deployment:smoke
```

External QA against a deployed URL (requires `SITE_URL`):

```powershell
$env:SITE_URL="https://athletehouze.com"
npm run external:qa
npm run launch:check
```

Use `https://athlete-houze.athlete-houze.workers.dev` for `SITE_URL` if the custom domain is not bound yet. Do not share `https://athletehouze.com` publicly until external QA passes on that host.

## Cloudflare deployment

1. Copy `.env.example` to `.env.local` and set variables:

   - `NEXT_PUBLIC_SITE_URL` — production URL for metadata / Open Graph
   - `DATABASE_URL` — required for dashboard demo data
   - `RESEND_API_KEY` — optional, for investor lead email notifications
   - `INVESTOR_NOTIFICATION_EMAIL` — optional recipient for leads

2. Preview locally (Workers runtime):

   ```bash
   npm run preview:sites
   ```

3. Deploy to Cloudflare Workers:

   ```bash
   npm run deploy:sites
   ```

Requires [Wrangler](https://developers.cloudflare.com/workers/wrangler/) authentication (`wrangler login`).

### Custom domain warning

**Do not share `https://athletehouze.com` publicly** until the DNS conflict is resolved (Cloudflare error 100117). The workers.dev URL is healthy for demos:

`https://athlete-houze.athlete-houze.workers.dev`

See [DEPLOYMENT.md](DEPLOYMENT.md) for apex DNS fix steps.

## MVP routes

MVP demo routes are **public-safe** and **demo-readonly** where noted (`APP_ENV=demo_readonly` disables mutations).

### Entry and vision

| Route | Description | Safety |
|-------|-------------|--------|
| `/` | MVP landing — AI Growth Staff thesis and route cards | Public, no DB |
| `/demo` | Public-safe founder demo hub | `noindex`, no DB |
| `/ecosystem-demo` | Static future-state ecosystem mockup (14 modules) | `noindex`, no DB |
| `/investor-package` | Investor-safe summary — no invented traction | `noindex`, no DB |
| `/investor-deck` | Slide viewer | `noindex` |

### Static dashboard mocks (no `DATABASE_URL`)

| Route | Description |
|-------|-------------|
| `/dashboard/passport` | Athlete Passport mock (Jaylen Carter) |
| `/dashboard/recruiter-map` | Football Recruiter Map, Opportunity Graph, Contact Engine, and Coach Outreach Drafts mock |

**Football Opportunity Graph** is a source-linked pathway database for football opportunities across college, high school, youth/flag, adult/recreational, semi-pro, pro/developmental, and international football. Coverage is pass 1 — verify before use. CSV exports: `tools/football-contact-engine/outputs/`.

### Recruiter Map / Football Opportunity Graph safety

- Not globally complete — coverage pass starter data
- Verify every source URL before use
- Public-source contacts only
- Individual outreach only — no bulk messaging
- No email is sent from Athlete Houze MVP
- Honor removal and do-not-contact requests
- Contact data can become stale

### Founder / internal only

| Route | Description |
|-------|-------------|
| `/founder/demand-crm` | Demand Validation CRM mock (founder/operator infrastructure — not athlete-facing) |
| `/dashboard/demand-crm` | Redirects to `/founder/demand-crm` |

### DB-backed dashboard (optional)

| Route | Description |
|-------|-------------|
| `/dashboard` | Command Center — momentum, athlete graph, autopilot |
| `/dashboard/profile` | Athlete Opportunity Profile |
| `/dashboard/pilot-proof` | Pilot proof funnel |
| `/dashboard/gtm-proof` | GTM proof dashboard |
| `/dashboard/demo` | Founder demo ops |
| `/dashboard/deployment` | Deployment readiness |

### Public share

| Route | Description |
|-------|-------------|
| `/passport/share/[token]` | Published passport share (DB-backed when configured) |
| `/api/healthz` | Safe health JSON — no secrets |

## Project structure

```
src/app/                    App Router pages, layouts, API routes
src/lib/athlete-houze/      Canonical static MVP data (source of truth)
src/components/athlete-houze/  Shared MVP UI components
src/app/dashboard/          Dashboard routes (static mocks + optional DB)
src/db/                     Drizzle schema (optional for full demo)
docs/                       Canonical MVP documentation
scripts/                    Smoke tests, predeploy checks
```

### Legacy / archived (not current MVP)

The earlier **Virtual Performance Campus** (3D/R3F campus homepage) direction is **archived**. Campus and HUD components remain in the repo but are **not routed**. The current MVP is the static shell documented in [docs/CURSOR_HANDOFF.md](docs/CURSOR_HANDOFF.md) — landing page, demo hub, ecosystem mockup, and static dashboard mocks.

## Documentation

### Canonical MVP docs

- [docs/MVP_PHASE_PRD.md](docs/MVP_PHASE_PRD.md) — MVP product requirements
- [docs/ECOSYSTEM_MAP.md](docs/ECOSYSTEM_MAP.md) — Brands, modules, stakeholders, athlete types
- [docs/RECRUITER_MAP_PRD.md](docs/RECRUITER_MAP_PRD.md) — Recruiter Map / Contact Intelligence
- [docs/DEMAND_VALIDATION_CRM_PRD.md](docs/DEMAND_VALIDATION_CRM_PRD.md) — Founder/internal demand validation CRM (`/founder/demand-crm`)
- [docs/FOCUS_GROUP_RESEARCH_PLAN.md](docs/FOCUS_GROUP_RESEARCH_PLAN.md) — Field research plan
- [docs/SAFETY_AND_TRUST_RULES.md](docs/SAFETY_AND_TRUST_RULES.md) — Safety and trust rules
- [docs/BUILD_ORDER.md](docs/BUILD_ORDER.md) — Implementation sequence
- [docs/CURSOR_HANDOFF.md](docs/CURSOR_HANDOFF.md) — Session handoff and route map

### Operational docs

- [DEPLOYMENT.md](DEPLOYMENT.md) — build, env vars, Cloudflare publish steps
- [docs/DEMO_RUNBOOK.md](docs/DEMO_RUNBOOK.md) — external demo operations
- [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md) — environment modes
- [QA-REPORT.md](QA-REPORT.md) — QA checklist
- [SITE-HANDOFF.md](SITE-HANDOFF.md) — deployment handoff

## Investor deck assets

Place PNG slides at `public/assets/investor-deck/01.png` through `15.png`. Titles are defined in `src/lib/investor-deck.ts`.

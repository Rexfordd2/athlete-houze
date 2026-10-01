# External Demo Environment Variables

> Placeholders only — set in Vercel/Netlify/Cloudflare dashboard, never commit real values.

## Required for read-only external demo

```env
APP_ENV=demo_readonly
NEXT_PUBLIC_DEMO_MODE=true
ENABLE_DEMO_MUTATIONS=false
ENABLE_DEMO_RESET=false
AI_PROVIDER=mock
DATABASE_URL=<rotated-demo-database-url>
DEMO_ATHLETE_ID=00000000-0000-4000-8000-000000000001
SITE_URL=https://your-demo-url.example
```

## Optional

```env
# Not needed when AI_PROVIDER=mock
OPENAI_API_KEY=sk-placeholder-replace-me

# Developer health diagnostics in production (optional)
ENABLE_DEV_HEALTH=false

# Recruiting Board Builder — mock/dev-seed session for external route QA
# ENABLE_RECRUITING_BOARD_DEV_SEED=true

# Optional live external recruiting-engine job during external:qa
# LIVE_RECRUITING_ENGINE_QA=true
# RECRUITING_ENGINE_SERVICE_URL=https://recruiting-engine.example.com
# RECRUITING_ENGINE_SERVICE_TOKEN=replace-with-service-token
```

## Variable reference

| Variable | External demo value | Notes |
| --- | --- | --- |
| `APP_ENV` | `demo_readonly` | Blocks mutations regardless of other flags |
| `NEXT_PUBLIC_DEMO_MODE` | `true` | UI hints only; does not enable writes |
| `ENABLE_DEMO_MUTATIONS` | `false` | Must stay false for public demo |
| `ENABLE_DEMO_RESET` | `false` | Blocks destructive reset in deploy |
| `AI_PROVIDER` | `mock` | No live OpenAI calls in demo |
| `DATABASE_URL` | rotated demo DB | Use dedicated demo Postgres; rotate if ever committed |
| `SITE_URL` | public HTTPS URL | Required for `npm run external:qa` |
| `OPENAI_API_KEY` | unset or placeholder | Optional; not needed for mock mode |
| `ENABLE_RECRUITING_BOARD_DEV_SEED` | `true` on demo hosts that allow mock boards | Enables `/api/recruiting-board/dev-seed` for seeded board/drafts/plan QA |
| `LIVE_RECRUITING_ENGINE_QA` | unset by default | When `true`, external QA also runs a live engine job (requires service URL/token) |
| `RECRUITING_ENGINE_SERVICE_URL` | engine base URL | Used by app `external` mode and optional live QA |
| `RECRUITING_ENGINE_SERVICE_TOKEN` | shared bearer token | Never expose on `/health` or athlete UI |

## Vercel setup

1. Import repo → set root directory (project root).
2. Framework preset: Next.js.
3. Add environment variables above for **Production** (and Preview if needed).
4. Run `npm run db:migrate` and `npm run db:seed` against demo DB before first deploy.
5. Deploy → set `SITE_URL` to the Vercel production URL → redeploy if needed.
6. Run `SITE_URL=https://your-app.vercel.app npm run external:qa` locally or in CI.

## Netlify setup

1. Connect repo → build command: `npm run build` → publish: `.next` (use Next.js runtime plugin).
2. Add env vars in Site settings → Environment variables.
3. Use Netlify Postgres or external Neon for `DATABASE_URL`.
4. Set `SITE_URL` to `https://your-site.netlify.app`.
5. Run external QA after deploy.

## Cloudflare (existing repo scripts)

This repo includes OpenNext Cloudflare scripts:

```bash
npm run build:sites
npm run deploy:sites
```

Set secrets via Wrangler (never in git). See `DEPLOYMENT.md` for Workers-specific steps.

## Verification after configure

```bash
npm run launch:check
SITE_URL=https://your-demo-url.example npm run external:qa
```

### Recruiting Board Builder external QA

`npm run external:qa` always includes Recruiting Board routes:

- `/dashboard/recruiting-board` (+ empty board/drafts/plan)
- Optional mock session via `/api/recruiting-board/dev-seed` (no local Python)
- Banned technical/outreach language, safety banner, hydration markers, mobile overflow heuristics
- In-process engine mode contracts (missing external config → safe public error; production local mode blocked)
- Optional live engine job when `LIVE_RECRUITING_ENGINE_QA=true`

```bash
# Default — no live engine / no local Python
SITE_URL=https://your-demo-url.example npm run external:qa

# Optional live external engine (service must be reachable)
LIVE_RECRUITING_ENGINE_QA=true \
RECRUITING_ENGINE_SERVICE_URL=https://recruiting-engine.example.com \
RECRUITING_ENGINE_SERVICE_TOKEN=replace-with-service-token \
SITE_URL=https://your-demo-url.example \
npm run external:qa:live
```

See also: `docs/SECRET_ROTATION_NOTICE.md`, `docs/EXTERNAL_DEMO_LAUNCH_REPORT.md`, `docs/ENVIRONMENT.md`, `docs/RECRUITING_BOARD_PRODUCTION_DEPLOYMENT.md` (production Cloudflare + external engine).

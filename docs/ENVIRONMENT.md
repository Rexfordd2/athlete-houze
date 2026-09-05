# Environment Configuration

## APP_ENV Options

| Value | Purpose |
|-------|---------|
| `local` | Local development; mutations allowed by default |
| `test` | Vitest/CI |
| `preview` | Isolated football-beta remote preview Worker (`wrangler.preview.jsonc`); mutations disabled |
| `preview_readonly` | Safest preview deploy alias; mutations disabled |
| `demo_readonly` | External founder demo; mutations disabled |
| `demo_writable` | Controlled writable demo; requires `ENABLE_DEMO_MUTATIONS=true` |
| `production` | Production app shell; demo mutations off unless explicitly enabled |

Remote preview Worker setup: `docs/FOOTBALL_BETA_PREVIEW_ENVIRONMENT.md`.

If unset, defaults to `local` (non-production) or `production` (production Node env).

## NEXT_PUBLIC_DEMO_MODE

Public UI hint that the app is in demo context. Does **not** enable mutations by itself.

## ENABLE_DEMO_MUTATIONS

Server-side guard for **demo/GTM/pilot** writable surfaces. Required for writable demo in deployed environments. Does **not** gate real Recruiting Board builds (see Recruiting Board builds policy below).

**Production / public pilot policy:** keep `false` (or unset). Only set `true` with `APP_ENV=demo_writable` for a controlled internal demo.

## ENABLE_DEMO_RESET

Requires `ENABLE_DEMO_MUTATIONS=true` **and** explicit confirmation in UI. Disabled by default in deployed environments.

## Coach review (`ENABLE_COACH_REVIEW` / `NEXT_PUBLIC_ENABLE_COACH_REVIEW`)

| Flag | Purpose |
|------|---------|
| `ENABLE_COACH_REVIEW` | Server gate for `/api/recruiting-board/.../coach-review` |
| `NEXT_PUBLIC_ENABLE_COACH_REVIEW` | Client nav/UI gate (build-time) |

Forced **off** when `APP_ENV` is `demo_readonly` or `preview_readonly`. In production, both must be `true` to enable coach review; default is off. Rebuild after changing `NEXT_PUBLIC_*`.

## DATABASE_URL

- Required for dashboard SSR and smoke checks.
- Never returned in API responses, deployment dashboard, or health endpoints.
- Only presence (`dbConfigured: true/false`) is exposed.

## SITE_URL

Public canonical URL for share links, `npm run external:qa`, and `npm run launch:check`. Only the host label is shown in safe summaries. Separate from `NEXT_PUBLIC_SITE_URL` (build-time metadata / Open Graph).

**Production target:**

```env
SITE_URL=https://athletehouze.com
```

**PowerShell (run after custom domain is bound, or against workers.dev for pre-DNS QA):**

```powershell
$env:SITE_URL="https://athletehouze.com"
npm run external:qa
npm run launch:check
```

If the custom domain is not active yet, use the workers.dev URL for testing only:

```powershell
$env:SITE_URL="https://athlete-houze.athlete-houze.workers.dev"
npm run external:qa
```

Do **not** share `https://athletehouze.com` publicly until external QA passes on that host.

## Legal document readiness (`LEGAL_*`)

Required in `NODE_ENV=production` before **private** athlete profile / board save. Marketing homepage and anonymous football preview stay available when unset.

| Variable | Purpose |
|----------|---------|
| `LEGAL_PRIVACY_VERSION` | Non-placeholder Privacy document version string |
| `LEGAL_TERMS_VERSION` | Non-placeholder Terms document version string |
| `LEGAL_APPROVED_AT` | ISO-8601 timestamp when operator-approved docs were configured |
| `LEGAL_APPROVED_BY` | Operator contact label (internal gate only — never shown as “legally approved”) |
| `LEGAL_APPROVAL_BASIS` | Required `founder_operator`. Not a claim of attorney review. |
| `LEGAL_DOCUMENTS_EFFECTIVE_AT` | ISO-8601 effective date (falls back to `LEGAL_APPROVED_AT` if unset) |
| `LEGAL_PRIVACY_CONTENT_HASH` | SHA-256 hex of the approved Privacy document body |
| `LEGAL_TERMS_CONTENT_HASH` | SHA-256 hex of the approved Terms document body |
| `LEGAL_PRIVACY_DOCUMENT_ID` | Optional Privacy document id (defaults to `privacy`) |
| `LEGAL_TERMS_DOCUMENT_ID` | Optional Terms document id (defaults to `terms`) |

Public URLs are `SITE_URL` + `/privacy` and `SITE_URL` + `/terms`. Do **not** set versions to `placeholder-v1` / `terms-placeholder-v1` (or other `placeholder*` values) — those keep private onboarding fail-closed. Missing configuration surfaces as typed `LEGAL_CONFIGURATION_ERROR`, not as a missing athlete profile. This gate is **not** a COPPA/compliance claim. Do not set `AUTHENTICATED_WORKFLOW_READY=true` until authenticated workflow tests pass.

## Secret Handling Rules

1. Never log raw `DATABASE_URL` or API keys.
2. Never expose secrets in `/api/healthz`, deployment dashboard, or public pages.
3. Use `.env.local` locally; use platform env vars in deploy targets.
4. Replace placeholders in `.env.example` — do not copy real credentials into docs.

## Examples (no real secrets)

```bash
# Safest external demo
APP_ENV=demo_readonly
NEXT_PUBLIC_DEMO_MODE=true
ENABLE_DEMO_MUTATIONS=false
ENABLE_DEMO_RESET=false
DATABASE_URL=postgresql://USER@HOST:5432/DATABASE?sslmode=require
SITE_URL=https://demo.example.com

# Internal writable demo (controlled)
APP_ENV=demo_writable
ENABLE_DEMO_MUTATIONS=true
ENABLE_DEMO_RESET=false
```

## Recruiting engine integration

Cloudflare Workers cannot run the local Python recruiting engine. Use `external` mode in deployed environments.

| Variable | Purpose |
|----------|---------|
| `RECRUITING_ENGINE_MODE` | `local` (Node dev), `external` (HTTP service), or `dev_seed` (safe demo package) |
| `RECRUITING_ENGINE_SERVICE_URL` | Base URL for the external recruiting engine service (main app → engine) |
| `RECRUITING_ENGINE_SERVICE_TOKEN` | Shared bearer token (main app and engine service must match) |
| `RECRUITING_ENGINE_PYTHON` | Python executable for **local** app mode, or for the engine **service** process (`python` / `python3` / venv path) |

### External engine service environment

Used by `services/recruiting-engine` (Node + Python Docker/host process):

| Variable | Required | Purpose |
|----------|----------|---------|
| `RECRUITING_ENGINE_SERVICE_TOKEN` | Yes | Auth for `/recruiting-engine/*` job endpoints |
| `NODE_ENV` | Recommended | Set `production` on the engine host |
| `RECRUITING_ENGINE_PORT` / `PORT` | No | Listen port (`PORT` preferred on PaaS; default `8787`) |
| `RECRUITING_ENGINE_HOST` | No | Bind host (default `0.0.0.0`) |
| `RECRUITING_ENGINE_DATA_DIR` | No | Durable job/idempotency/results directory (local default `services/recruiting-engine/.local-data`; Render preview `/var/data/recruiting-engine`) |
| `RECRUITING_ENGINE_PYTHON` | No | Python binary used to run `tools/football-contact-engine` |
| `RECRUITING_ENGINE_WORK_ROOT` | No | Scratch/work directory for per-job athlete CSVs (defaults under data dir) |
| `FOOTBALL_CONTACT_ENGINE_ROOT` | No | Path to `tools/football-contact-engine` (do not delete contact lake) |
| `RECRUITING_ENGINE_VERSION` / `_BUILD_SHA` / `_BUILD_TIME` | No | Returned by public `GET /health` and `GET /healthz` only |
| `RECRUITING_ENGINE_ALLOWED_ORIGIN` | No | Reserved for browser CORS; **not required** — the main app calls the engine server-to-server |


Defaults:

- Unset on Cloudflare/workers runtimes → `external`
- Unset in local Node dev → `local`
- Unset in `APP_ENV=test` → `dev_seed`

`local` mode is rejected on Cloudflare Workers and when `APP_ENV=production`, with a safe public error. `dev_seed` requires the same guard as the dev seed route (`ENABLE_RECRUITING_BOARD_DEV_SEED=true` in production).

### Local external wiring (recommended for website ↔ engine QA)

Terminal 1 — engine service (default port **8787**):

```bash
export RECRUITING_ENGINE_SERVICE_TOKEN=dev-local-token
npm run recruiting-engine:serve
```

Or with Docker (from repo root):

```bash
docker build -f services/recruiting-engine/Dockerfile -t athlete-houze-recruiting-engine .
docker run --rm -p 8787:8787 \
  -e RECRUITING_ENGINE_SERVICE_TOKEN=dev-local-token \
  athlete-houze-recruiting-engine
curl -s http://127.0.0.1:8787/health
```

`.env.local` for production-like Next.js ↔ engine QA:

```env
RECRUITING_BOARD_SESSION_STORE=db
RECRUITING_ENGINE_MODE=external
RECRUITING_ENGINE_SERVICE_URL=http://localhost:8787
RECRUITING_ENGINE_SERVICE_TOKEN=dev-local-token
```

Use `RECRUITING_BOARD_SESSION_STORE=json` only for local filesystem demos (no Postgres). Production and production-like QA must use `db`.

Terminal 2 — main app:

```bash
npm run dev
```

Then open `/dashboard/recruiting-board` and submit a build. The app creates a session, posts a safe intake to the engine, polls status, and stores the sanitized package result.

External service: `services/recruiting-engine/` (also `npm run recruiting-engine:dev` for watch mode). See that README for Docker, health, and job curl examples.

### External QA (Recruiting Board)

`npm run external:qa` (requires `SITE_URL`) includes Recruiting Board Builder checks. Default runs use mock/dev-seed routes and **do not** need local Python. Optional live engine:

```bash
npm run external:qa:live
# or:
LIVE_RECRUITING_ENGINE_QA=true SITE_URL=https://your-host npm run external:qa
```

Requires `RECRUITING_ENGINE_SERVICE_URL` + `RECRUITING_ENGINE_SERVICE_TOKEN` when live QA is enabled. See `docs/EXTERNAL_DEMO_ENV_VARS.md`.

`ENABLE_RECRUITING_BOARD_INTERNAL_DIAGNOSTICS=true` adds operator-only package docs (`readmeWeeklyUseMd`, expansion report) under `diagnostics` on recruiting-board API responses. Athlete-facing `package` payloads omit those keys entirely (they are not blanked).

### Policy: Recruiting Board builds vs `ENABLE_DEMO_MUTATIONS`

Real Recruiting Board builds and athlete board updates (verify / tracker / target status) do **not** require `ENABLE_DEMO_MUTATIONS`.

| Variable | Purpose |
|----------|---------|
| `ENABLE_RECRUITING_BOARD_BUILDS` | Optional. Set `false` to force-disable builds. When unset in production, builds are allowed only with full external+db config (below). |
| `ENABLE_DEMO_MUTATIONS` | Demo/GTM/pilot writable surfaces only — keep `false` for production pilots. |
| `ENABLE_RECRUITING_BOARD_DEV_SEED` | Dev-seed / mock board only. |

Production allows real external builds when all of these are set:

- `RECRUITING_BOARD_SESSION_STORE=db`
- `RECRUITING_ENGINE_MODE=external`
- `DATABASE_URL`
- `RECRUITING_ENGINE_SERVICE_URL`
- `RECRUITING_ENGINE_SERVICE_TOKEN`

Misconfiguration returns a safe **503**; readonly demo policy returns **403**.

## Recruiting board session storage

Cloudflare Workers cannot rely on local `.data` JSON session files. Production must use Postgres.

| Variable | Purpose |
|----------|---------|
| `RECRUITING_BOARD_SESSION_STORE` | `json` (local `.data` demos only) or `db` (Postgres via Drizzle — required for production / production-like QA) |
| `RECRUITING_BOARD_STORAGE` | Legacy alias: `filesystem` → `json`, `drizzle` → `db` |

Defaults:

- Unset in `NODE_ENV=test` → `json`
- Unset in local Node without `DATABASE_URL` → `json`
- Unset in local Node with `DATABASE_URL` → `db`
- Unset in production → `db` (requires `DATABASE_URL`)

Production rejects `json` / `filesystem` with a safe config error. Using `json` with `RECRUITING_ENGINE_MODE=external` or `APP_ENV=production` logs a warning — switch to `db` for production-like QA. Tables live in migration `0013_recruiting_board_sessions.sql`.

## Production deployment (Recruiting Board + external engine)

Step-by-step checklist (env, migration, deploy order, QA, rollback, security):

→ **`docs/RECRUITING_BOARD_PRODUCTION_DEPLOYMENT.md`**

**Queue note:** The external engine’s in-memory job queue is **private-pilot only** (single replica). Do not run multiple engine replicas or treat in-memory jobs as public-production ready. Durable upgrade plan (docs only): **`docs/RECRUITING_ENGINE_DURABLE_QUEUE_PLAN.md`**.

Engine host env template: `services/recruiting-engine/.env.example`.

## Intelligence Spine (Vanta / NIL Roster)

Cross-app report ingestion into Neon Postgres (not D1). Full reference: `docs/intelligence-spine/ENVIRONMENT.md`.

| Variable | Purpose |
|----------|---------|
| `APP_REPORT_TOKEN` | Bearer token for `POST /api/app-reports` |
| `APP_REPORT_HMAC_SECRET` | HMAC secret for signed requests |
| `APP_REPORT_ALLOWED_ORIGINS` | Optional browser Origin allowlist |
| `APP_REPORT_RATE_LIMIT` / `APP_REPORT_RATE_WINDOW_MS` | Ingest rate limiting |
| `AI_INTERPRETER_URL` | Optional external brief explainer |

Sender apps use `ATHLETE_HOUZE_REPORT_URL` + matching token/HMAC secrets (server-only).

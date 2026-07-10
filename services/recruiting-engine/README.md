# Recruiting Engine Service

Deployable Node.js HTTP service that wraps `tools/football-contact-engine` for environments where the Python engine cannot run inside Cloudflare Workers.

## What this service does

- Accepts a safe public athlete intake payload (`RecruitingEngineBuildRequest`)
- Writes an engine-compatible athlete CSV into a service-local work directory
- Runs the existing weekly package workflow (no matching logic changes)
- Parses the seven required weekly package files
- Returns a safe `RecruitingEnginePackageResult` JSON payload
- Strips private fields and applies safety gates via the shared recruiting-board parser
- Never sends outreach (email/SMS) or automates contact

## What this service does **not** do yet

- Horizontal scaling — jobs are stored in an **in-memory queue (private-pilot only)**
- Durable retries across process restarts
- Multi-tenant isolation beyond bearer token auth

**Private pilot only:** The in-memory queue is acceptable for local/dev and a **single** external engine replica. It is **not** acceptable for public production (jobs are lost on restart; replicas do not share state).

**Upgrade plan (docs only — not implemented):** `docs/RECRUITING_ENGINE_DURABLE_QUEUE_PLAN.md`

## Requirements

- Node.js 20+
- Python 3.10+ with `tools/football-contact-engine` dependencies installed
- Run from the Athlete Houze repository root (or set `FOOTBALL_CONTACT_ENGINE_ROOT`)

## Environment

Template: `.env.example` in this folder (placeholders only). Production checklist: `docs/RECRUITING_BOARD_PRODUCTION_DEPLOYMENT.md`.

| Variable | Required | Purpose |
|----------|----------|---------|
| `RECRUITING_ENGINE_SERVICE_TOKEN` | Yes | Bearer token for job endpoints (`/recruiting-engine/*`) |
| `NODE_ENV` | Recommended | Set `production` on the host process |
| `RECRUITING_ENGINE_PORT` | No | Listen port (default `8787`) |
| `RECRUITING_ENGINE_HOST` | No | Bind host (default `0.0.0.0`) |
| `RECRUITING_ENGINE_PYTHON` | No | Python executable (default `python`; Docker image uses `/opt/engine-venv/bin/python`) |
| `RECRUITING_ENGINE_WORK_ROOT` | No | Service-local job work directory (athlete CSVs / scratch). Default: `services/recruiting-engine/.work` |
| `FOOTBALL_CONTACT_ENGINE_ROOT` | No | Override path to `tools/football-contact-engine` (contact lake lives under this tree — do not delete) |
| `RECRUITING_ENGINE_VERSION` | No | Version string returned by `GET /health` |
| `RECRUITING_ENGINE_BUILD_SHA` | No | Optional build/commit id for health |
| `RECRUITING_ENGINE_BUILD_TIME` | No | Optional build timestamp for health |
| `RECRUITING_ENGINE_ALLOWED_ORIGIN` | No | Reserved for browser CORS if ever needed. **Not required today** — the main app calls this service server-to-server via `RECRUITING_ENGINE_SERVICE_URL`. |


### Main app URL wiring

On the Next.js / Workers app (not this service):

```env
RECRUITING_ENGINE_MODE=external
RECRUITING_ENGINE_SERVICE_URL=http://127.0.0.1:8787
RECRUITING_ENGINE_SERVICE_TOKEN=<same token as the service>
```

## Run locally (Node)

```bash
# From repo root
export RECRUITING_ENGINE_SERVICE_TOKEN=dev-local-token
npm run recruiting-engine:dev
# or without watch:
npm run recruiting-engine:serve
```

The serve/dev scripts preload a no-op `server-only` stub so shared recruiting-board modules can run outside Next.js.

## Run locally (Docker)

Build from the **repository root** (context must include `tools/football-contact-engine` and shared `src/lib` modules):

```bash
docker build -f services/recruiting-engine/Dockerfile -t athlete-houze-recruiting-engine .
```

Run:

```bash
docker run --rm -p 8787:8787 \
  -e RECRUITING_ENGINE_SERVICE_TOKEN=dev-local-token \
  athlete-houze-recruiting-engine
```

Optional volume for durable work files:

```bash
docker run --rm -p 8787:8787 \
  -e RECRUITING_ENGINE_SERVICE_TOKEN=dev-local-token \
  -v recruiting-engine-work:/app/services/recruiting-engine/.work \
  athlete-houze-recruiting-engine
```

Health check (public — no token):

```bash
curl -s http://127.0.0.1:8787/health
```

Expected shape:

```json
{
  "status": "ok",
  "service": "recruiting-engine",
  "version": "0.1.0",
  "build": { "sha": "unknown", "time": "unknown" }
}
```

Submit a test job (token required):

```bash
curl -s -X POST http://127.0.0.1:8787/recruiting-engine/jobs \
  -H "Authorization: Bearer dev-local-token" \
  -H "Content-Type: application/json" \
  -d '{
    "athlete_id": "web-athlete-demo",
    "sport": "football",
    "position": "WR",
    "grad_year": "2027",
    "current_level": "high_school",
    "desired_levels": ["college_fbs", "college_fcs"],
    "states_regions": ["TX", "LA"],
    "country_preference": "US",
    "football_type": "tackle",
    "urgency": "medium"
  }'
```

Poll status and fetch result:

```bash
curl -s http://127.0.0.1:8787/recruiting-engine/jobs/<external_job_id> \
  -H "Authorization: Bearer dev-local-token"

curl -s http://127.0.0.1:8787/recruiting-engine/jobs/<external_job_id>/result \
  -H "Authorization: Bearer dev-local-token"
```

## Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/health` | Public | Liveness — `status: ok`, version/build info only (no secrets/paths) |
| `POST` | `/recruiting-engine/jobs` | Bearer | Create job, returns `external_job_id` + `queued` |
| `GET` | `/recruiting-engine/jobs/:jobId` | Bearer | Status (`queued` \| `running` \| `completed` \| `failed`) with `progress_label` |
| `GET` | `/recruiting-engine/jobs/:jobId/result` | Bearer | Safe package result when complete |

Job endpoints require `Authorization: Bearer <RECRUITING_ENGINE_SERVICE_TOKEN>`.
Public error responses never include stack traces or raw filesystem paths.

## Tests

```bash
npm run recruiting-engine:test
# Optional live Python integration:
RECRUITING_ENGINE_INTEGRATION=1 npm run recruiting-engine:test
```

## Main app integration

Set in the Next.js / Workers environment:

```env
RECRUITING_ENGINE_MODE=external
RECRUITING_ENGINE_SERVICE_URL=http://127.0.0.1:8787
RECRUITING_ENGINE_SERVICE_TOKEN=dev-local-token
```

The main app external adapter creates a durable session job id, then polls session GET (which may poll this service) until completion.

## Deployment notes

- **In-memory queue = private-pilot only.** Run **one** engine worker replica. Do not run multiple replicas until a durable queue exists (see `docs/RECRUITING_ENGINE_DURABLE_QUEUE_PLAN.md`).
- Persist or mount `RECRUITING_ENGINE_WORK_ROOT` if you need job scratch files across restarts (job *state* is still in-memory — a volume does not fix that).
- Keep `tools/football-contact-engine/outputs` contact-lake seed data available in the image or volume; weekly builds read that lake. **Never delete the contact lake** during rollback.
- Rotate `RECRUITING_ENGINE_SERVICE_TOKEN` like any shared secret; never expose it on `/health` or in client bundles.
- Prefer private networking between the main app and this service.
- Public error responses must not include raw stack traces or filesystem paths.
- Monitor failed jobs (engine logs + app session failure). After a durable queue lands, query failed job rows.
- End-to-end production steps (app env, migrations, QA, rollback): `docs/RECRUITING_BOARD_PRODUCTION_DEPLOYMENT.md`.


# Recruiting Board Builder — Production Deployment Checklist

Deploy Recruiting Board Builder on the **Cloudflare (OpenNext) app** with an **external recruiting-engine service**. Cloudflare Workers cannot run local Python; production must use `RECRUITING_ENGINE_MODE=external` and Postgres session storage.

Related: `docs/ENVIRONMENT.md`, `services/recruiting-engine/README.md`, `docs/RECRUITING_ENGINE_DURABLE_QUEUE_PLAN.md`, `docs/ROLLBACK_PLAN.md`, `docs/SECRET_ROTATION_NOTICE.md`, `docs/EXTERNAL_DEMO_ENV_VARS.md`.

**Do not commit real secrets.** Use placeholders in git; set values only in the host secret store (Wrangler / Cloudflare dashboard / engine host).

---

## 1. Main Cloudflare app environment

Set these on the Workers / OpenNext deploy target (runtime secrets + build-time `NEXT_PUBLIC_*` as noted).

| Variable | Production value | Notes |
|----------|------------------|-------|
| `DATABASE_URL` | Postgres URL | Required. Never expose in client bundles, `/api/healthz`, or HTML. |
| `RECRUITING_BOARD_SESSION_STORE` | `db` | Required on Workers. `json` / filesystem is rejected in production. |
| `RECRUITING_ENGINE_MODE` | `external` | Required. `local` is blocked on Workers and when `APP_ENV=production`. |
| `RECRUITING_ENGINE_SERVICE_URL` | `https://recruiting-engine.example.com` | Base URL of the engine service (no trailing path). Server-to-server only. |
| `RECRUITING_ENGINE_SERVICE_TOKEN` | shared secret | Must match the engine service. **Never** prefix with `NEXT_PUBLIC_`. |
| `APP_ENV` | `production` (or `demo_readonly` for public demos) | See policy below. |
| `SITE_URL` | public HTTPS origin | Required for `npm run external:qa`. |

### Policy: Recruiting Board builds vs `ENABLE_DEMO_MUTATIONS`

Real Recruiting Board builds do **not** use `ENABLE_DEMO_MUTATIONS`. Production allows builds when `RECRUITING_BOARD_SESSION_STORE=db`, `RECRUITING_ENGINE_MODE=external`, and `DATABASE_URL` + engine URL/token are set. Optional kill switch: `ENABLE_RECRUITING_BOARD_BUILDS=false`.

| Context | `ENABLE_DEMO_MUTATIONS` |
|---------|-------------------------|
| Production pilot / public share | `false` (or unset) |
| Controlled writable demo only | `true` **and** `APP_ENV=demo_writable` |

Keep `ENABLE_DEMO_RESET=false` unless an operator explicitly needs reset with UI confirmation.

### Policy: coach review (`NEXT_PUBLIC_ENABLE_COACH_REVIEW` / `ENABLE_COACH_REVIEW`)

Coach review is **off** for `APP_ENV=demo_readonly` and `preview_readonly`.

| Flag | Role | Production default |
|------|------|--------------------|
| `ENABLE_COACH_REVIEW` | Server API gate | unset / `false` |
| `NEXT_PUBLIC_ENABLE_COACH_REVIEW` | Client nav / UI gate (build-time) | unset / `false` |

Enable **both** only for an internal production coach workflow:

```env
ENABLE_COACH_REVIEW=true
NEXT_PUBLIC_ENABLE_COACH_REVIEW=true
```

Rebuild/redeploy after changing any `NEXT_PUBLIC_*` value.

### Keep disabled in production

```env
ENABLE_RECRUITING_BOARD_DEV_SEED=false
ENABLE_RECRUITING_BOARD_INTERNAL_DIAGNOSTICS=false
ENABLE_DEV_HEALTH=false
LIVE_RECRUITING_ENGINE_QA=false
```

### Example (placeholders only)

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require
RECRUITING_BOARD_SESSION_STORE=db
RECRUITING_ENGINE_MODE=external
RECRUITING_ENGINE_SERVICE_URL=https://recruiting-engine.example.com
RECRUITING_ENGINE_SERVICE_TOKEN=replace-with-service-token
APP_ENV=production
ENABLE_DEMO_MUTATIONS=false
ENABLE_DEMO_RESET=false
ENABLE_COACH_REVIEW=false
NEXT_PUBLIC_ENABLE_COACH_REVIEW=false
ENABLE_RECRUITING_BOARD_DEV_SEED=false
ENABLE_RECRUITING_BOARD_INTERNAL_DIAGNOSTICS=false
# Optional; omit or true when db+external config above is complete:
# ENABLE_RECRUITING_BOARD_BUILDS=true
SITE_URL=https://athletehouze.com
```

---

## 2. External engine service environment

Host: Node process or Docker image from `services/recruiting-engine/` (see that README).

**Queue policy (private pilot):** The engine uses an **in-memory job queue (private-pilot only)**. Run **exactly one** worker replica. Do **not** scale horizontally until a durable queue is implemented — see `docs/RECRUITING_ENGINE_DURABLE_QUEUE_PLAN.md`. Public launch must not rely on in-memory job state.

| Variable | Required | Production guidance |
|----------|----------|---------------------|
| `RECRUITING_ENGINE_SERVICE_TOKEN` | Yes | Same value as the Cloudflare app. Rotate on schedule / after exposure. |
| `RECRUITING_ENGINE_PYTHON` | Recommended | Absolute path to Python 3.10+ (or image venv: `/opt/engine-venv/bin/python`). |
| `NODE_ENV` | Recommended | `production` |
| `RECRUITING_ENGINE_WORK_ROOT` | Recommended | Persistent volume for per-job athlete CSV scratch (e.g. `/var/lib/recruiting-engine/work`). Job *state* is still in-memory (private-pilot only); a volume does not survive queue loss on restart. |
| `FOOTBALL_CONTACT_ENGINE_ROOT` | If not repo-layout | Absolute path to `tools/football-contact-engine`. Default: `<repo>/tools/football-contact-engine`. |
| `RECRUITING_ENGINE_HOST` | Optional | Default `0.0.0.0` |
| `RECRUITING_ENGINE_PORT` | Optional | Default `8787` (map via reverse proxy / TLS terminator). |
| `RECRUITING_ENGINE_ALLOWED_ORIGIN` | Optional | Reserved for browser CORS. **Not required** — the main app calls the engine server-to-server. Leave unset unless you intentionally add browser clients. |
| `RECRUITING_ENGINE_VERSION` / `_BUILD_SHA` / `_BUILD_TIME` | Optional | Returned on public `GET /health` only (no secrets/paths). |

### Contact engine path

- Default layout: repository includes `tools/football-contact-engine` (Docker build context from repo root).
- Override with `FOOTBALL_CONTACT_ENGINE_ROOT=/absolute/path/to/football-contact-engine`.
- Keep contact-lake seed/outputs available to that tree. **Never delete the contact lake** during rollback or redeploy.

### Example (placeholders only)

```env
NODE_ENV=production
RECRUITING_ENGINE_SERVICE_TOKEN=replace-with-service-token
RECRUITING_ENGINE_PYTHON=/opt/engine-venv/bin/python
RECRUITING_ENGINE_WORK_ROOT=/var/lib/recruiting-engine/work
FOOTBALL_CONTACT_ENGINE_ROOT=/app/tools/football-contact-engine
RECRUITING_ENGINE_HOST=0.0.0.0
RECRUITING_ENGINE_PORT=8787
# RECRUITING_ENGINE_ALLOWED_ORIGIN=   # leave unset for server-to-server
```

Also see `services/recruiting-engine/.env.example`.

---

## 3. Database

### Apply migration

```bash
# With DATABASE_URL pointing at the production (or pilot) database:
npm run db:migrate
```

Migration files:

- `src/db/migrations/0013_recruiting_board_sessions.sql` (session / target / draft tables)
- `src/db/migrations/0014_recruiting_board_external_engine.sql` (`external_job_id`, engine status / poll fields)

### Verify tables exist

Confirm these relations (names exact):

- `recruiting_board_sessions`
- `recruiting_board_targets`
- `recruiting_board_drafts`
- `recruiting_board_proof_gaps`
- `recruiting_board_weekly_tasks`
- `recruiting_board_verification_events`
- `recruiting_board_coach_notes`
- enum `recruiting_board_source_type` (`dev_seed` \| `local_engine` \| `external_engine`)
- Session columns from `0014` for external mode: `external_job_id`, `engine_mode`, `engine_status` (and related poll/error fields)

Example (psql):

```sql
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name LIKE 'recruiting_board_%'
ORDER BY 1;
```

### Verify session write / read

1. Submit one build from `/dashboard/recruiting-board` (or authenticated API `POST /api/recruiting-board/build`).
2. Confirm a row in `recruiting_board_sessions` with matching `id`.
3. Poll `GET /api/recruiting-board/<sessionId>` until `completed` or `failed`.
4. Reload the session URL — status and package summary must survive process restart (DB-backed).

### Verify target / draft / proof / task persistence

After a successful build:

| Concern | Table / check |
|---------|----------------|
| Targets | `recruiting_board_targets` rows for `session_id` |
| Drafts | `recruiting_board_drafts` rows |
| Proof gaps | `recruiting_board_proof_gaps` rows |
| Weekly tasks | `recruiting_board_weekly_tasks` rows (after tracker updates) |
| Verifications | `recruiting_board_verification_events` after “opened source” / verify actions |

UI: Best 25 Board, Draft Center, and Weekly Plan must show the same session after refresh.

---

## 4. Deployment steps (in order)

### 1) Deploy external engine service

```bash
# From repo root — Docker example
docker build -f services/recruiting-engine/Dockerfile -t athlete-houze-recruiting-engine .
docker run -d --name recruiting-engine -p 8787:8787 \
  -e NODE_ENV=production \
  -e RECRUITING_ENGINE_SERVICE_TOKEN=replace-with-service-token \
  -e RECRUITING_ENGINE_PYTHON=/opt/engine-venv/bin/python \
  -v recruiting-engine-work:/app/services/recruiting-engine/.work \
  athlete-houze-recruiting-engine
```

Or `npm run recruiting-engine:serve` on a host with Python + contact engine installed. Prefer private networking to the Cloudflare app.

### 2) Confirm `/health`

```bash
curl -sS https://recruiting-engine.example.com/health
```

Expect JSON shaped like `{ "status": "ok", "service": "recruiting-engine", "version": "...", "build": { ... } }` with **no** token, work paths, or stack traces.

### 3) Submit authenticated test job

```bash
curl -sS -X POST https://recruiting-engine.example.com/recruiting-engine/jobs \
  -H "Authorization: Bearer replace-with-service-token" \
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

Then poll `GET /recruiting-engine/jobs/<external_job_id>` and fetch `/result` when `completed`. Unauthorized requests must return a safe public error (no stack).

### 4) Deploy Cloudflare app with external mode env

1. Set main-app env vars from §1 (Wrangler secrets / Cloudflare dashboard).
2. Confirm migration `0013` applied (§3).
3. Build and deploy:

```bash
npm run typecheck
npm run lint
npm run test
npm run build:sites
npm run deploy:sites
```

### 5) Run external QA

```bash
# Default Recruiting Board route QA (no live engine required)
SITE_URL=https://your-production-or-workers-host npm run external:qa

# Optional live engine job through the same service URL/token
LIVE_RECRUITING_ENGINE_QA=true \
RECRUITING_ENGINE_SERVICE_URL=https://recruiting-engine.example.com \
RECRUITING_ENGINE_SERVICE_TOKEN=replace-with-service-token \
SITE_URL=https://your-production-or-workers-host \
npm run external:qa:live
```

### 6) Run one private pilot build

1. Confirm the engine host is a **single replica** (in-memory queue — private-pilot only).
2. Open `/dashboard/recruiting-board` on the deployed host.
3. Submit a real (non-dev-seed) intake for a private pilot athlete.
4. Wait until the board completes; open Board / Drafts / Plan.
5. Confirm `source_type` / engine path is external (session stored in DB, not `.data` JSON).
6. Note: engine restart during a build will lose in-memory job state; athlete should retry with a new build if that happens.

### 7) Review logs

- Cloudflare Worker / app logs: no `DATABASE_URL`, no service token, no raw Python traceback.
- Engine service logs: job ids and public error codes only; no token echo on `/health`.
- Failed jobs: athlete UI shows a safe public message only. **Monitor** failed builds during the pilot (app session `failed` + engine logs). Durable failed-job queries land with the queue upgrade plan.

### 8) Confirm no unsafe payload fields

Athlete-facing session/package JSON and engine request/result contracts must **not** include fields such as:

- `stack` / `stack_trace`
- `csv_path` / `engine_root` / `python_command` / `run_py` / `contact_lake_path`
- Operator docs: `readmeWeeklyUseMd`, `targetExpansionReportMd` must be **absent** from athlete `package` (not blank strings). They appear only under `diagnostics` when `ENABLE_RECRUITING_BOARD_INTERNAL_DIAGNOSTICS=true` — keep that **off** in production.

Canonical lists: `RECRUITING_ENGINE_FORBIDDEN_REQUEST_KEYS` and `RECRUITING_ENGINE_FORBIDDEN_PACKAGE_RESULT_KEYS` in `src/lib/recruiting-board/recruiting-engine-contract.ts`.

### 9) Confirm no outreach automation

- No mailto / tel / sms auto-send actions in athlete UI.
- Drafts remain copy-after-verify; no email/SMS sending from the engine or app.
- Safety banner and copy emphasize human review.

### 10) Confirm no guarantee language

- No “guaranteed scholarship”, “will get recruited”, or similar outcome promises in UI or package text.
- See `docs/SAFETY_AND_TRUST_RULES.md`. External QA flags banned technical/outreach language; spot-check pilot copy manually.

---

## 5. Rollback plan

| Action | How | Notes |
|--------|-----|-------|
| Hide nav | Remove or comment the Recruiting Board entry in `src/components/athlete-houze/SystemNav.tsx`, redeploy | Stops discovery; deep links may still work until route is disabled. |
| Disable route | Redeploy a known-good build without Recruiting Board pages, or return a maintenance response for `/dashboard/recruiting-board*` | Prefer a quick nav hide + stop new builds. |
| Stop new engine builds | Unset `RECRUITING_ENGINE_SERVICE_URL` / token on the app, or stop the engine host | App returns a safe public config error; existing DB sessions remain. |
| Demo-only mode (if safe) | `APP_ENV=demo_readonly`, `ENABLE_DEMO_MUTATIONS=false`; optionally `RECRUITING_ENGINE_MODE=dev_seed` **only** with `ENABLE_RECRUITING_BOARD_DEV_SEED=true` on a non-public host | Do **not** enable dev-seed on a public production share. |
| Preserve DB | Do **not** drop `recruiting_board_*` tables or truncate pilot sessions | Keep for audit / resume. |
| Contact lake | Do **not** delete `tools/football-contact-engine` outputs / lake data | Rebuilds depend on it. |

Full product rollback notes: `docs/ROLLBACK_PLAN.md`.

---

## 6. Security notes

1. **Rotate** `RECRUITING_ENGINE_SERVICE_TOKEN` if it was ever committed, logged, or shared in chat; update app + engine together, then restart both.
2. **Never** expose the token client-side (`NEXT_PUBLIC_*`, HTML, browser network tab for first-party pages should not show it — only server → engine).
3. Keep `ENABLE_RECRUITING_BOARD_INTERNAL_DIAGNOSTICS=false` and `ENABLE_DEV_HEALTH=false` in production.
4. Public errors must not return raw stack traces, filesystem paths, or SQL.
5. Prefer private networking between Workers and the engine; if the engine is on the public internet, rely on TLS + bearer token and restrict source IPs when possible.
6. Rotate `DATABASE_URL` per `docs/SECRET_ROTATION_NOTICE.md` if historically exposed.

---

## 7. Acceptance criteria (go / no-go)

**Go** when all are true:

- [ ] Engine `/health` OK; authenticated test job completes
- [ ] Cloudflare app env: `db` store + `external` mode + URL/token set
- [ ] Migrations `0013` + `0014` applied; session/target/draft/proof/task persistence verified
- [ ] Engine is a **single replica** (in-memory queue accepted for private pilot only)
- [ ] `npm run external:qa` passes against `SITE_URL`
- [ ] One private pilot build completed end-to-end
- [ ] Logs clean of secrets and stack traces; failed jobs monitored
- [ ] No unsafe payload fields; no outreach automation; no guarantee language
- [ ] Coach review and demo mutations left off unless explicitly approved
- [ ] No secrets in git (`.env.example` / `.env.engine.example` placeholders only)
- [ ] Public launch blocked until durable queue plan is implemented (`docs/RECRUITING_ENGINE_DURABLE_QUEUE_PLAN.md`)

**No-go** when any fail: missing external URL/token, `local` mode on Workers, `json` session store in production, contact lake deleted, token in client bundle, QA blockers on Recruiting Board routes, **multiple engine replicas on the in-memory queue**, or treating in-memory jobs as public-production ready.

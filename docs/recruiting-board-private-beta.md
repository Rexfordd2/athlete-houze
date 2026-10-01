# Recruiting Board Builder — Private Beta Release Lock

**Status: Private beta ready**  
**Not** full public production until a durable engine queue exists.

Lock date: **2026-07-10**  
Related: `docs/RECRUITING_BOARD_PRODUCTION_DEPLOYMENT.md`, `docs/RECRUITING_ENGINE_DURABLE_QUEUE_PLAN.md`, `docs/ENVIRONMENT.md`, `docs/SAFETY_AND_TRUST_RULES.md`, `services/recruiting-engine/README.md`.

This document is a release lock report only. It does not change product behavior, UX, safety gates, or engine matching logic.

---

## Final verdict

| Gate | Result |
|------|--------|
| Private beta | **Ready** — controlled cohort may use Recruiting Board Builder with external engine + Postgres sessions |
| Full public production | **Blocked** — engine job queue is still in-memory (single replica only) |

---

## Final validation commands

Run from the repository root.

### Core quality gates

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Optional engine-service unit suite:

```bash
npm run recruiting-engine:test
```

### External sync tests (10 checks)

```bash
npx vitest run src/lib/recruiting-board/sync-external-engine-session.test.ts
```

### Live production-like integration QA (29 checks)

Requires a running Next app, external recruiting-engine service, and Postgres (`DATABASE_URL`).

```bash
# PowerShell example
$env:SITE_URL="http://127.0.0.1:3000"
$env:RECRUITING_BOARD_SESSION_STORE="db"
$env:RECRUITING_ENGINE_MODE="external"
$env:RECRUITING_ENGINE_SERVICE_URL="http://127.0.0.1:8787"
# RECRUITING_ENGINE_SERVICE_TOKEN + DATABASE_URL from .env.local
$env:ENABLE_RECRUITING_BOARD_INTERNAL_DIAGNOSTICS="false"
$env:ENABLE_DEMO_MUTATIONS="false"
npx tsx scripts/recruiting-board-production-integration-qa.ts
```

Checklist IDs **1–29** run in that script. Item **30** (typecheck/lint/tests/build) is recorded as skip there — run the npm scripts above separately.

Deployed-host route QA (optional, needs `SITE_URL`):

```bash
SITE_URL=https://your-host npm run external:qa
# optional live engine through the same service:
LIVE_RECRUITING_ENGINE_QA=true npm run external:qa:live
```

### Lock-run results (2026-07-10)

| Command | Result |
|---------|--------|
| `npm run typecheck` | Pass |
| `npm run lint` | Pass (0 errors; unused-var warnings only) |
| `npm test` | Pass (545 passed, 1 skipped) |
| `npm run build` | Pass |
| `npm run recruiting-engine:test` | Pass (6 passed, 1 skipped) |
| External sync tests | **10/10** pass |
| Live production integration QA | **29/29** pass (item 30 covered by npm scripts above) |

Prior production-like live QA also confirmed: external engine build completes, DB session persistence, Board / Drafts / Plan render from DB, safety gates pass, athlete API omits operator metadata (`readmeWeeklyUseMd` / `targetExpansionReportMd`).

---

## What works

- Athlete intake → `POST /api/recruiting-board/build` → external engine job → poll → completed package in Postgres
- Session store mode `db` with migrations `0013` + `0014`
- `source_type=external_engine`, `engine_mode=external`, `external_job_id` persisted
- Best 25 Board, Draft Center, and Weekly Plan hydrate from DB after refresh
- Safety gates strip forbidden technical / operator fields from athlete-facing payloads
- Production blocks `RECRUITING_BOARD_SESSION_STORE=json` and `RECRUITING_ENGINE_MODE=local`
- No mailto / tel / SMS / auto-send outreach from the board or engine
- External engine `/health` is public and secret-free; job endpoints require bearer token
- Dev-seed and internal diagnostics remain behind explicit flags (off for private beta)

---

## What is intentionally limited

- **In-memory engine job queue** — private beta only; jobs are lost on engine restart/deploy
- **Exactly one** recruiting-engine replica — do not horizontally scale
- **Football contact engine** path only (existing weekly package workflow); no matching-logic changes in this lock
- Coach review UI/API off unless both server and `NEXT_PUBLIC_*` flags are explicitly approved
- Demo mutations / demo reset / recruiting-board dev-seed / internal diagnostics **off** for private beta hosts
- Failed engine jobs are **not** auto-retried; athlete starts a **new** build
- Not a public marketing launch; not multi-tenant hard isolation beyond shared bearer token

---

## Public production blockers

Do **not** treat this release as full public production until all of the following are true:

1. **Durable engine queue** implemented and validated (see `docs/RECRUITING_ENGINE_DURABLE_QUEUE_PLAN.md`) — jobs survive process restart; status/result not solely in-process memory
2. Failed-job monitoring that does not depend only on ad-hoc log grepping (durable `failed` records queryable by operators)
3. Explicit go decision that multi-replica / concurrency is either still single-worker-safe or upgraded with shared queue + safe Python concurrency
4. Production deploy checklist in `docs/RECRUITING_BOARD_PRODUCTION_DEPLOYMENT.md` fully signed off on the public host (including `npm run external:qa` against the public `SITE_URL`)

Until then: **private beta ready; public production blocked.**

---

## Required environment variables

### Main app (Cloudflare / Next)

| Variable | Private beta value |
|----------|--------------------|
| `DATABASE_URL` | Postgres URL |
| `RECRUITING_BOARD_SESSION_STORE` | `db` |
| `RECRUITING_ENGINE_MODE` | `external` |
| `RECRUITING_ENGINE_SERVICE_URL` | Engine base URL (server-to-server) |
| `RECRUITING_ENGINE_SERVICE_TOKEN` | Shared secret (never `NEXT_PUBLIC_*`) |
| `APP_ENV` | `production` (or controlled internal host) |
| `SITE_URL` | Public or pilot HTTPS origin (for external QA) |
| `ENABLE_DEMO_MUTATIONS` | `false` / unset |
| `ENABLE_DEMO_RESET` | `false` / unset |
| `ENABLE_COACH_REVIEW` / `NEXT_PUBLIC_ENABLE_COACH_REVIEW` | `false` / unset unless approved |
| `ENABLE_RECRUITING_BOARD_DEV_SEED` | `false` |
| `ENABLE_RECRUITING_BOARD_INTERNAL_DIAGNOSTICS` | `false` |
| `ENABLE_DEV_HEALTH` | `false` |
| `LIVE_RECRUITING_ENGINE_QA` | `false` on the deployed host |

Optional kill switch: `ENABLE_RECRUITING_BOARD_BUILDS=false` stops new builds.

### External engine service

| Variable | Required | Notes |
|----------|----------|-------|
| `RECRUITING_ENGINE_SERVICE_TOKEN` | Yes | Must match main app |
| `RECRUITING_ENGINE_PYTHON` | Recommended | Python 3.10+ / venv path |
| `NODE_ENV` | Recommended | `production` |
| `RECRUITING_ENGINE_WORK_ROOT` | Recommended | Scratch volume (does **not** persist job state) |
| `FOOTBALL_CONTACT_ENGINE_ROOT` | If not repo layout | Path to `tools/football-contact-engine` |
| `RECRUITING_ENGINE_HOST` / `RECRUITING_ENGINE_PORT` | Optional | Default `0.0.0.0:8787` |

Full tables: `docs/ENVIRONMENT.md`, `services/recruiting-engine/.env.example`.

---

## External engine service setup

1. Deploy **one** replica from `services/recruiting-engine/` (Node host or Docker from repo root).
2. Confirm `GET /health` returns ok JSON with no token or filesystem paths.
3. Confirm authenticated `POST /recruiting-engine/jobs` + status/result polling.
4. Point the main app at the service with `RECRUITING_ENGINE_MODE=external` and matching token.
5. Keep the contact lake under `tools/football-contact-engine` — **never delete** during rollback or redeploy.

```bash
# From repo root — local serve
export RECRUITING_ENGINE_SERVICE_TOKEN=replace-with-service-token
npm run recruiting-engine:serve

# Docker example
docker build -f services/recruiting-engine/Dockerfile -t athlete-houze-recruiting-engine .
docker run -d --name recruiting-engine -p 8787:8787 \
  -e NODE_ENV=production \
  -e RECRUITING_ENGINE_SERVICE_TOKEN=replace-with-service-token \
  -e RECRUITING_ENGINE_PYTHON=/opt/engine-venv/bin/python \
  athlete-houze-recruiting-engine
```

Details: `services/recruiting-engine/README.md`, `docs/RECRUITING_BOARD_PRODUCTION_DEPLOYMENT.md` §2–4.

---

## Database migration status

| Migration | Purpose | Private beta |
|-----------|---------|--------------|
| `0013_recruiting_board_sessions.sql` | Sessions, targets, drafts, proof gaps, weekly tasks, verification, coach notes | **Required — applied** |
| `0014_recruiting_board_external_engine.sql` | `external_job_id`, engine status / poll fields | **Required — applied** |

Apply with `DATABASE_URL` set:

```bash
npm run db:migrate
```

Verify relations: `recruiting_board_sessions`, `recruiting_board_targets`, `recruiting_board_drafts`, `recruiting_board_proof_gaps`, `recruiting_board_weekly_tasks`, `recruiting_board_verification_events`, `recruiting_board_coach_notes`, enum `recruiting_board_source_type`.

**Not yet:** durable `recruiting_engine_jobs` (or equivalent) — that is a public-production blocker, not a private-beta blocker under this lock.

---

## Safety rules

Canonical product rules: `docs/SAFETY_AND_TRUST_RULES.md`. Recruiting Board specifics:

- No guarantee / outcome language (“guaranteed scholarship”, “will get recruited”, etc.)
- No automatic outreach (email, SMS, mailto, tel send actions)
- Drafts are copy-after-verify; human review required
- Athlete-facing package/API must not expose `stack`, CSV paths, engine roots, Python commands, contact-lake paths, or operator docs
- Operator docs (`readmeWeeklyUseMd`, `targetExpansionReportMd`) only under `diagnostics` when `ENABLE_RECRUITING_BOARD_INTERNAL_DIAGNOSTICS=true` — keep **off**
- Forbidden key lists: `RECRUITING_ENGINE_FORBIDDEN_*` in `src/lib/recruiting-board/recruiting-engine-contract.ts`
- Public errors only — no raw stack traces, SQL, or secrets in client responses
- Minor / contact scraping rules from the safety doc still apply; board uses public institutional sources via the existing engine workflow

Do **not** weaken safety gates for private beta.

---

## Known limitations

- Engine restart mid-build drops in-memory job state; session may fail or time out — athlete retries with a new build
- Single active job concurrency on the engine today
- Work volume mount persists scratch files only, not queue state
- No horizontal engine scaling
- Coach review and multi-sport expansion are out of private-beta default scope
- Custom domain / public share readiness for the wider site may still be gated by separate DNS / `external:qa` host checks (`QA-REPORT.md`) — this lock is for Recruiting Board Builder readiness, not whole-site public launch

---

## Private beta operating rules

1. Invite only a **controlled cohort** (internal operators + approved pilot athletes/families). Do not announce as public launch.
2. Run **exactly one** recruiting-engine replica.
3. Keep env as in “Required environment variables” — no local engine, no json session store, no demo mutation flags on the beta host.
4. Prefer private networking between app and engine; rotate `RECRUITING_ENGINE_SERVICE_TOKEN` if exposed.
5. Schedule builds so overlapping load stays within single-worker capacity.
6. If the engine is redeployed, warn active users that in-flight builds may need a retry.
7. Do not enable coach review, dev-seed, or internal diagnostics on the shared beta host without a written exception.
8. Do not scale to public traffic or marketing campaigns until durable queue blockers are cleared.

---

## Who can use it

| Audience | Access |
|----------|--------|
| Athlete Houze operators / founders | Yes — operate beta, monitor failures, run QA |
| Approved private beta athletes (and guardians as needed) | Yes — build boards, use Board / Drafts / Plan under safety copy |
| Coaches (review workflow) | No by default — flags off |
| General public / unpaid open signup | **No** — not public production |
| Investors / demo audiences | Use demo/dev-seed paths on non-beta hosts only; do not point public demos at the live external engine beta without controls |

Access is operational (invite + host configuration), not a separate auth product change in this lock.

---

## What must be monitored

| Signal | How |
|--------|-----|
| Failed builds | App session `status=failed` + athlete-safe `public_error`; engine logs by `external_job_id` |
| Engine health | `GET /health` on the engine host |
| Queue / restart risk | Engine process restarts, deploys, OOM — expect job loss until durable queue |
| Replica count | Must remain **1** |
| Secret leakage | App + engine logs must never show `DATABASE_URL`, service token, stack traces, or filesystem paths to clients |
| Payload safety | Spot-check session API JSON for forbidden operator/technical keys after deploys |
| Contact lake integrity | Confirm lake data present before beta sessions; never delete on rollback |
| Build latency / capacity | Single-worker queue depth; avoid stacking many concurrent beta builds |

---

## Rollback plan

| Action | How |
|--------|-----|
| Hide discovery | Remove/comment Recruiting Board nav entry; redeploy |
| Stop new builds | Unset engine URL/token on the app, set `ENABLE_RECRUITING_BOARD_BUILDS=false`, or stop the engine host |
| Preserve data | Do **not** drop `recruiting_board_*` tables or truncate pilot sessions |
| Preserve contact lake | Do **not** delete `tools/football-contact-engine` lake/outputs |
| Full product rollback | `docs/ROLLBACK_PLAN.md` + `docs/RECRUITING_BOARD_PRODUCTION_DEPLOYMENT.md` §5 |

---

## Suggested commit (docs lock only)

```text
docs: lock Recruiting Board private beta release status

Record validation commands, private-beta-ready verdict, and public
production blockers (durable engine queue) without changing product behavior.
```

Do not push unless explicitly instructed.

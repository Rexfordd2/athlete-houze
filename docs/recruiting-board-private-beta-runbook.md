# Recruiting Board Builder — Private Beta Operating Runbook

**Audience:** Operators running a controlled beta with **1–5 athletes**.  
**Scope:** Operate only. Do not change product behavior, safety gates, or engine matching logic.  
**Status:** Private beta only — not public production (in-memory engine queue; single replica).

Related:

- Release lock: `docs/recruiting-board-private-beta.md`
- Deploy checklist: `docs/RECRUITING_BOARD_PRODUCTION_DEPLOYMENT.md`
- Env reference: `docs/ENVIRONMENT.md`
- Engine service: `services/recruiting-engine/README.md`
- Safety: `docs/SAFETY_AND_TRUST_RULES.md`
- Durable queue blocker: `docs/RECRUITING_ENGINE_DURABLE_QUEUE_PLAN.md`
- Rollback (product-wide): `docs/ROLLBACK_PLAN.md`

**Do not put real secrets in this file or in chat logs.** Use placeholders; set values only in the host secret store.

---

## 1. Pre-flight checklist

Complete every item before inviting athletes.

### Database

- [ ] `DATABASE_URL` is set on the main app (Postgres; never expose to clients or `/api/healthz`)
- [ ] Migrations applied with `npm run db:migrate`:
  - `0013_recruiting_board_sessions.sql`
  - `0014_recruiting_board_external_engine.sql`
- [ ] Tables exist: `recruiting_board_sessions`, `_targets`, `_drafts`, `_proof_gaps`, `_weekly_tasks`, `_verification_events`, `_coach_notes`
- [ ] Session columns from `0014` present: `external_job_id`, `engine_mode`, `engine_status`, poll/error fields

### Main app env (required for beta)

| Variable | Required value |
|----------|----------------|
| `DATABASE_URL` | Postgres URL |
| `RECRUITING_BOARD_SESSION_STORE` | `db` |
| `RECRUITING_ENGINE_MODE` | `external` |
| `RECRUITING_ENGINE_SERVICE_URL` | Engine base URL (no trailing path; server-to-server) |
| `RECRUITING_ENGINE_SERVICE_TOKEN` | Shared bearer secret (**never** `NEXT_PUBLIC_*`) |

Also set `APP_ENV=production` (or a controlled internal host) and `SITE_URL` to the beta origin for QA.

### Keep off unless debugging / approved

| Variable | Beta default |
|----------|--------------|
| `ENABLE_RECRUITING_BOARD_INTERNAL_DIAGNOSTICS` | `false` / unset — enable only while debugging operator docs |
| `ENABLE_RECRUITING_BOARD_DEV_SEED` | `false` |
| `ENABLE_DEMO_MUTATIONS` | `false` |
| `ENABLE_DEMO_RESET` | `false` |
| `ENABLE_DEV_HEALTH` | `false` |
| `LIVE_RECRUITING_ENGINE_QA` | `false` on the beta host |

Optional kill switch (leave unset or `true` when config is ready): `ENABLE_RECRUITING_BOARD_BUILDS`.

### Coach Review flag policy

Coach review is **off by default** for private beta.

| Flag | Role | Beta policy |
|------|------|-------------|
| `ENABLE_COACH_REVIEW` | Server API gate | `false` / unset |
| `NEXT_PUBLIC_ENABLE_COACH_REVIEW` | Client nav/UI (build-time) | `false` / unset |

Enable **both** only with a written exception for an internal coach workflow, then rebuild/redeploy (any `NEXT_PUBLIC_*` change requires a rebuild). Forced off when `APP_ENV` is `demo_readonly` or `preview_readonly`.

### External engine

- [ ] Engine service is running and reachable from the main app
- [ ] Token on the engine matches the main app
- [ ] **Exactly one** engine replica (in-memory queue — do not scale horizontally)
- [ ] Contact lake under `tools/football-contact-engine` is present — **never delete** it
- [ ] `GET /health` returns ok JSON with no secrets or filesystem paths

### Cohort

- [ ] Invite list is 1–5 approved athletes (and guardians as needed)
- [ ] Athletes know this is a private pilot, not a public launch
- [ ] Schedule builds so overlapping load stays within single-worker capacity

---

## 2. How to start services

Run from the repository root unless noted.

### A. External recruiting engine (Terminal 1)

```bash
# Set token in the environment or engine host secret store — do not commit it
export RECRUITING_ENGINE_SERVICE_TOKEN=replace-with-service-token
npm run recruiting-engine:serve
```

Default listen: `0.0.0.0:8787`. Docker alternative: see `services/recruiting-engine/README.md` and `docs/RECRUITING_BOARD_PRODUCTION_DEPLOYMENT.md` §2–4.

Confirm **one** process/container only.

### B. Main app (Terminal 2)

Ensure `.env.local` / host secrets include the required beta set from §1, then:

```bash
# Local operator host
npm run dev

# Or production-style after build
npm run start
```

Default local app port: **3000**. Deployed beta uses the Cloudflare / OpenNext host with the same env contract.

### C. Health check

```bash
curl -sS http://127.0.0.1:8787/health
# or the deployed engine base URL
```

Expect shape like:

```json
{
  "status": "ok",
  "service": "recruiting-engine",
  "version": "...",
  "build": { "sha": "...", "time": "..." }
}
```

No token, work paths, or stack traces.

### D. Test job (authenticated)

```bash
curl -sS -X POST http://127.0.0.1:8787/recruiting-engine/jobs \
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

Then:

```bash
curl -sS http://127.0.0.1:8787/recruiting-engine/jobs/<external_job_id> \
  -H "Authorization: Bearer replace-with-service-token"

curl -sS http://127.0.0.1:8787/recruiting-engine/jobs/<external_job_id>/result \
  -H "Authorization: Bearer replace-with-service-token"
```

Statuses: `queued` → `running` → `completed` or `failed`. Unauthorized calls must return a safe public error (no stack).

Optional end-to-end QA (after app + engine + DB are up): see commands in `docs/recruiting-board-private-beta.md` (integration QA script / `npm run external:qa`).

---

## 3. Athlete beta flow

Guide each athlete through this path. One job at a time when possible.

| Step | Where | Operator / athlete actions |
|------|--------|----------------------------|
| 1. Create intake | `/dashboard/recruiting-board` | Athlete fills intake and submits. Creates session + starts external engine job via `POST /api/recruiting-board/build`. |
| 2. Build board | Same page (progress) | UI polls session (~3s). Wait for `completed`. Do not restart the engine mid-build. |
| 3. Verify sources | `/dashboard/recruiting-board/board?session=<id>` | Open each source URL. Confirm before treating a contact as usable. |
| 4. Review drafts | `/dashboard/recruiting-board/drafts?session=<id>` | Draft Center is copy-after-verify. Unlock copy only after source confirmation. |
| 5. Use weekly plan | `/dashboard/recruiting-board/plan?session=<id>` | Follow weekly tasks / tracker. Update tracker as work is done. |
| 6. Manual outreach only | Outside the product | Athlete/family sends messages themselves. **No** in-app send, mailto, tel, or SMS automation. |

Coach review route (`/dashboard/recruiting-board/review/[sessionId]`) stays unused unless both coach-review flags are explicitly approved.

If a build fails: athlete starts a **new** build (no auto-retry). Record the failure in the beta log (§8).

---

## 4. Monitoring checklist

After each build (and spot-check after deploys), verify:

| Check | How |
|-------|-----|
| External job created | Session has `external_job_id`; engine accepted `POST /recruiting-engine/jobs` |
| External job completed | Engine status `completed`; session status `completed` |
| Session persisted in DB | Row in `recruiting_board_sessions`; reload Board/Drafts/Plan after refresh |
| Targets saved | Rows in `recruiting_board_targets` for `session_id` |
| Drafts saved | Rows in `recruiting_board_drafts` |
| Proof gaps saved | Rows in `recruiting_board_proof_gaps` |
| No unsafe payload fields | Athlete session/package JSON must **not** include `stack`, `csv_path`, `engine_root`, `python_command`, `run_py`, `contact_lake_path`, or operator docs (`readmeWeeklyUseMd`, `targetExpansionReportMd`) on the athlete `package` |
| No mailto / tel / sms links | No `mailto:`, `tel:`, `sms:`, `smsto:` in athlete-facing URLs or send actions |
| No auto-send | Drafts remain copy-only; engine never sends outreach |
| No guarantee language | No “guaranteed scholarship”, “will get recruited”, or similar outcome promises |

Also watch:

- Engine replica count remains **1**
- Engine process restarts / OOM (in-memory jobs are lost)
- App + engine logs: no `DATABASE_URL`, service token, raw Python traceback, or filesystem paths in client responses
- Failed sessions: athlete-safe `public_error` only

Canonical forbidden-key lists: `RECRUITING_ENGINE_FORBIDDEN_*` in `src/lib/recruiting-board/recruiting-engine-contract.ts`.

---

## 5. Failure response

| Failure | What you see | Operator response |
|---------|--------------|-------------------|
| Engine job fails | Session `failed`; athlete-safe public error; engine status `failed` | Note `external_job_id` + public error. Check engine logs (no secret echo). Athlete starts a **new** build. Do not auto-retry the same job. |
| External service unavailable | Build/config errors; network / upstream codes; `/health` down | Confirm engine process is up and URL/token match. Restore single replica. Pause new athlete builds until healthy. |
| DB unavailable | Store/session errors (often 503); persistence fails | Fix Postgres / `DATABASE_URL`. Do not switch beta to `json` store. Do not drop tables. Resume when writes succeed. |
| Polling timeout | Build stays non-terminal past ~10 minutes; or engine restarted mid-job | Check engine still running and job status. If job lost (restart), tell athlete to start a new build. Avoid stacking concurrent builds. |
| Bad payload | Forbidden fields, parse/safety rejection, or unsafe public error | Do not weaken safety gates. Capture session id + time. Spot-check API JSON. Escalate to engineering with redacted logs only. |
| Source count shortfall | Fewer usable / verified sources than expected; fallback-heavy board | Do not invent contacts. Have athlete verify every remaining source. Flag fallback-only rows for manual review (§6). Consider intake/region constraints; schedule a fresh build only if appropriate. |

**Never** delete the contact lake or truncate `recruiting_board_*` tables to “fix” a failure.

---

## 6. Manual review rules

Operators and athletes must follow these before any outreach:

1. **Every source URL verified before outreach** — open the official page; confirm the contact still appears and is football-relevant.
2. **Fallback-only contacts need review** — rows flagged `fallback_only` / `needs_manual_review` are not ready for casual use; extra human check required. Copy unlock may be blocked until review rules are satisfied.
3. **Stale contacts do not get used** — if marked stale / recheck needed / source dead, do not outreach. Re-verify or skip.
4. **No promises of offers, scholarships, or replies** — drafts and conversations must not claim outcomes. See `docs/SAFETY_AND_TRUST_RULES.md` and contact-engine outreach docs under `tools/football-contact-engine/docs/`.

Outreach is always **manual**, individual, and human-reviewed. Athlete Houze does not send email or SMS.

---

## 7. Rollback plan

Use when the beta must stop accepting new work or discovery must be hidden.

| Action | How | Notes |
|--------|-----|-------|
| Hide Recruiting Board nav | Comment/remove the Recruiting Board entry in `src/components/athlete-houze/SystemNav.tsx`, redeploy | Stops discovery; deep links may still work until routes are disabled |
| Disable build endpoint | Set `ENABLE_RECRUITING_BOARD_BUILDS=false` on the main app (or unset engine URL/token) | New builds return a safe blocked/config error |
| Keep DB records | Do **not** drop or truncate `recruiting_board_*` | Preserve for audit / resume |
| Stop external engine service | Stop the single engine process/container | In-flight jobs fail; existing DB sessions remain |
| Do not delete contact lake | Leave `tools/football-contact-engine` lake/outputs intact | Required for future rebuilds |

Optional soft modes: `APP_ENV=demo_readonly` / `preview_readonly` (builds off). Full product rollback: `docs/ROLLBACK_PLAN.md` + `docs/RECRUITING_BOARD_PRODUCTION_DEPLOYMENT.md` §5.

After rollback, notify the cohort that new builds are paused and that existing verified work can still be reviewed offline if sessions remain readable.

---

## 8. Beta exit criteria

Before ending the private beta (or deciding to continue / expand), record:

| Metric / signal | Target / capture |
|-----------------|------------------|
| Number of successful builds | Count of sessions with `status=completed` for the cohort |
| Number of failed builds | Count of `status=failed` + short reason codes / public errors |
| Average build duration | From build submit → `completed` (note outliers and engine restarts) |
| Any safety incidents | Unsafe payload fields, mailto/tel/sms, auto-send attempts, guarantee language, secret leakage |
| Any athlete confusion points | Intake, verify flow, drafts unlock, weekly plan, error messages |
| Coach review feedback | Only if coach review was explicitly enabled; otherwise N/A — keep flags off by default |

### Exit decision guide

- **Continue private beta** if builds mostly succeed, safety checks stay clean, and confusion is fixable with ops guidance (not product changes in this runbook).
- **Pause / rollback** on repeated engine/DB failures, any safety incident, or capacity issues from the single replica.
- **Do not** treat exit as public production go until the durable engine queue blockers in `docs/RECRUITING_ENGINE_DURABLE_QUEUE_PLAN.md` are cleared and `docs/recruiting-board-private-beta.md` public-production gates pass.

### Suggested beta log fields (per athlete / build)

```text
date, athlete_id_or_alias, session_id, external_job_id,
outcome (completed|failed), duration_min,
safety_ok (y/n), notes, confusion_points
```

Keep PII minimal; never log tokens, `DATABASE_URL`, or raw stacks.

---

## Quick reference — routes and APIs

| Surface | Path |
|---------|------|
| Intake / build | `/dashboard/recruiting-board` |
| Best 25 Board | `/dashboard/recruiting-board/board?session=` |
| Draft Center | `/dashboard/recruiting-board/drafts?session=` |
| Weekly Plan | `/dashboard/recruiting-board/plan?session=` |
| Build API | `POST /api/recruiting-board/build` |
| Session poll/load | `GET /api/recruiting-board/[sessionId]` |
| Engine health | `GET {RECRUITING_ENGINE_SERVICE_URL}/health` |

---

## Operator reminders

1. Controlled cohort of **1–5** athletes only.
2. **One** recruiting-engine replica at all times.
3. Internal diagnostics and coach review stay **off** unless there is a written exception.
4. Failed jobs are not auto-retried — new build only.
5. No secrets in docs, tickets, or athlete-facing responses.
6. This runbook does not authorize public launch.

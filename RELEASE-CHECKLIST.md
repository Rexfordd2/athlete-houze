# Release Checklist — Athlete Houze

**Status:** **NOT COMPLETE** — code gates pass; production release blocked on operator-owned items
**Date:** 2026-08-06
**Branch:** `feat/mvp-static-shell`
**Production URL:** https://athletehouze.com (live, serving an older Worker version)
**Worker:** `athlete-houze` (Cloudflare, OpenNext)

Supersedes the RC-4C checklist. The custom-domain DNS/SSL blocker recorded in RC-4C is
**resolved** — apex and www both serve correctly (see live matrix below).

---

## Stack confirmation

| Component | Confirmed |
|-----------|-----------|
| Cloudflare Workers | Yes (`wrangler.jsonc`, worker `athlete-houze`) |
| OpenNext output | Yes (`@opennextjs/cloudflare`) |
| Data plane | Neon Postgres + Drizzle — **single canonical backend** |
| D1 implementation | **Does not exist in this repository** (verified, see below) |
| Custom domain routes | apex + www bound in `wrangler.jsonc` |

---

## Canonical architecture decision

One Postgres Intelligence Spine. There is **no** competing D1 implementation to reconcile:

| Claimed D1 artifact | Present |
|---------------------|---------|
| `src/lib/athlete-intelligence.ts` | No |
| `worker/athlete-houze-worker.mjs` | No |
| `drizzle/0000_athlete_houze_intelligence.sql` | No |
| `.openai/hosting.json` | No |
| `d1_databases` binding in any Wrangler config | No |

Canonical paths: `src/lib/intelligence-spine/*`, `src/db/schema/intelligence-spine.ts`,
migration `0020_intelligence_spine`, ingest `POST /api/app-reports`, surface
`/dashboard/intelligence`. Production traffic cannot split across backends because only
one backend exists.

---

## Code gates

| Gate | Command | Result |
|------|---------|--------|
| Typecheck | `npm run typecheck` | **PASS** |
| Lint | `npm run lint` | **PASS** (0 errors, 7 pre-existing warnings) |
| Tests | `npm run test` | **PASS** — 120 files, **1330** passed, 2 skipped, 56.3s |
| Production build | `npm run build` | **PASS** |
| Sites build | `npm run build:sites` | **PASS** — guard scrubbed and re-verified |
| Artifact inspection | `npm run verify:artifact` | **PASS** — 0 forbidden, 0 advisory |
| Internal links | `npm run check:links` | **PASS** — 0 dead links across 329 files |
| Accessibility + browser | `npm run test:a11y` | **PASS** — 38/38, desktop + mobile |

Baseline before this session: 1277 passed, **1 failed** (`preview-environment.test.ts` —
`tools/` leak detector). Now green.

> Run the suite in a shell where `RECRUITING_BOARD_SESSION_STORE` is **unset**. Leaving it
> exported from an earlier command makes several store-resolution tests fail spuriously.

---

## Defects reproduced and fixed in this session

| # | Defect | Evidence | Status |
|---|--------|----------|--------|
| 1 | Operator-only engine workspace with athlete intake data traced into the production Worker package | `.open-next/server-functions/default/tools/football-contact-engine` | **CONTAINED** — build/deploy scrub and refuse; **deploy still required** |
| 2 | Unauthenticated `POST /api/app-reports` returned **500** instead of 401 | live apex probe | **FIXED** — audit write is best-effort; auth failures always 401 |
| 3 | `/dashboard`, `/dashboard/intelligence`, `/dashboard/journey` returned **500** unauthenticated | live apex probe | **FIXED** — Clerk failure now fails closed to unauthenticated → `/sign-in` |
| 4 | Failing test in baseline suite | `npm run test` | **FIXED** |

### 1 — athlete intake data in the deployment artifact (highest severity)

Only the **preview** pipeline scrubbed `tools/` before packaging; `build:sites` and
`deploy:sites` called OpenNext directly with no scrub. `outputFileTracingExcludes` in
`next.config.ts` is configured but does not reliably exclude the tree.

A second exposure path was found later in this pass: the web-submitted intake files were
also **tracked in git**, because `.gitignore` covered only `job_*.csv`.

Full redacted write-up, affected artifacts, category-level data inventory, exposure
boundaries, and remaining remediation steps:
[`docs/SECURITY_NOTE_ARTIFACT_INTAKE_EXPOSURE.md`](docs/SECURITY_NOTE_ARTIFACT_INTAKE_EXPOSURE.md).
Do not restate identifying details here.

**Contained in code, not remediated** — the active production Worker version still
contains the data until a sanitized build is deployed.

### 2 — ingest returned 500 for unauthenticated callers

`writeAppReportAudit` ran before the 401 return and threw (`DATABASE_URL` / missing
`0020` tables), so rejection crashed into 500. Audit writes are now best-effort and
logged. `AUTH_NOT_CONFIGURED` now returns **401** rather than 503 so an unauthenticated
caller cannot probe deployment state and senders do not retry against a kill switch.

### 3 — private dashboards returned 500

`auth()` throws when the Worker has no Clerk keys. That error was neither
`AuthenticationRequiredError` nor `AccountDisabledError`, so page guards rethrew it into a
500. `getOptionalAuthenticatedIdentity()` now treats a Clerk configuration/outage failure
as unauthenticated and logs it. This stays fail-closed: no athlete data is reachable
without an authenticated identity, and guards redirect to `/sign-in`.

---

## Production database state (read-only inspection)

`npx tsx scripts/inspect-migration-state.ts` against the operator-classified **production**
database (`scripts/classify-database-targets.ts` → `.env.local` DATABASE_URL is production):

| Object | State |
|--------|-------|
| Applied Drizzle migrations | **15** |
| `athlete_graph_evidence` (0015) | MISSING |
| `athlete_stakeholder_invitations` (0016) | MISSING |
| `consent_records` (0017) | MISSING |
| `athlete_user_relationships` (0018) | MISSING |
| `recruiting_messages` (0019) | MISSING |
| All five `0020_intelligence_spine` tables | MISSING |

**Production schema stops at `0014_recruiting_board_external_engine`.** Migrations
`0015`–`0020` are unapplied.

This exactly matches precondition 1 of `docs/FOOTBALL_BETA_PRODUCTION_MIGRATION_PLAN.md`
("journal confirmed at `0014` only, no partial `0015+`"). That plan requires an ops backup
and **founder authorization** before applying on the primary, and states
"until all boxes are checked: production migrate remains blocked."

Migration `0020` is strictly additive — `CREATE TABLE IF NOT EXISTS`,
`CREATE INDEX IF NOT EXISTS`, constraints guarded by `EXCEPTION WHEN duplicate_object`.
No drops, alters, truncates, or reseeds.

**Not applied in this session. Requires founder authorization.**

---

## Production Worker environment (names only, no values)

`npx wrangler secret list --name athlete-houze`:

| Key | Present |
|-----|---------|
| `DATABASE_URL` | Yes |
| `AI_PROVIDER` | Yes |
| `DEMO_ATHLETE_ID` | Yes |
| `RECRUITING_BOARD_SESSION_STORE` | Yes |
| `RECRUITING_ENGINE_MODE` | Yes |
| `RECRUITING_ENGINE_SERVICE_URL` | Yes |
| `RECRUITING_ENGINE_SERVICE_TOKEN` | Yes |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | **No** |
| `CLERK_SECRET_KEY` | **No** |
| `APP_REPORT_TOKEN` | **No** |
| `APP_REPORT_HMAC_SECRET` | **No** |
| `APP_REPORT_ALLOWED_ORIGINS` | **No** |

Consequences while unset:
- No Clerk key → private dashboards cannot authenticate anyone. After this session's fix
  they redirect to `/sign-in` instead of returning 500, but sign-in cannot complete.
- No ingest secret → `POST /api/app-reports` correctly rejects every caller with 401.

> `wrangler secret list` is **not** the full picture. It does not show non-secret
> Worker `vars`, and it cannot show build-time values. `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
> is inlined when `build:sites` runs, so setting it as a secret afterwards has no effect —
> it must be present in the build environment and the result redeployed. The
> source-derived matrix is in
> [`docs/ENVIRONMENT_MATRIX.md`](docs/ENVIRONMENT_MATRIX.md), which also records that
> `AI_INTERPRETER_URL` is documented but read by no source file.

---

## Live acceptance matrix — https://athletehouze.com (before redeploy)

| Route | Status | Note |
|-------|--------|------|
| `/` | 200 | Campus homepage |
| `/recruiting-board` | 307 → `/dashboard/recruiting-board` | Alias correct |
| `/dashboard/recruiter-map` | 307 → `/dashboard/recruiting-board` | Legacy redirect correct |
| `/dashboard/recruiting-board` | 200 | |
| `/dashboard/passport` | 200 | Demo content, no real athlete PII |
| `/dashboard` | **500** | Fixed in code; needs redeploy |
| `/dashboard/intelligence` | **500** | Fixed in code; needs redeploy |
| `/dashboard/journey` | **500** | Fixed in code; needs redeploy |
| `/dashboard/setup` | **500** | Fixed in code; needs redeploy |
| `/sign-in`, `/sign-up` | 200 | Status 200 but the page **crashes** without Clerk keys — found in local browser acceptance, fixed in code, needs redeploy |
| `/investor-deck` | 200 | Slides 16–20 showed "Slide asset unavailable"; fixed in code, needs redeploy |
| `/investor-package` | 308 → `/investors` | |
| `/api/healthz` | 200 | |
| `/api/integrations/contract` | 200 | Public contract JSON, intentional |
| `POST /api/app-reports` (no auth) | **500** | Fixed in code; needs redeploy |
| `/this-route-does-not-exist` | 404 | |
| `https://www.athletehouze.com/` | 301 → apex | |

DNS resolves, TLS valid, apex and www consistent. No custom-domain/fallback mismatch
observed for the routes above.

Re-run after redeploy: `powershell -File scripts/live-acceptance-probe.ps1`.

---

## Blocked — requires operator action or external access

| # | Item | Why blocked |
|---|------|-------------|
| 1 | Apply migrations `0015`–`0020` to production | Founder authorization + ops backup required by the repo's own migration plan |
| 2 | Set Clerk keys on the production Worker | Credentials not available in this workspace |
| 3 | Set `APP_REPORT_TOKEN` / `APP_REPORT_HMAC_SECRET` | Secrets not available |
| 4 | Real Vanta sender integration | **Vanta repository is not in this workspace** |
| 5 | Real NIL Roster sender integration | **NIL Roster repository is not in this workspace** |
| 6 | End-to-end canary across both senders | Depends on 1–5 |
| 7 | Investor deck slides 16–20 | Image assets missing from repo |
| 8 | Redeploy so fixes reach production | Deploy authorization (wrangler is authenticated) |

Only one git repository exists in this workspace: `C:/Users/13109/Desktop/Athlete Houze`
(remote `https://github.com/Rexfordd2/athlete-houze.git`). Items 4–6 cannot be completed
from here regardless of effort.

---

## Definition of done — current state

| Condition | Met |
|-----------|-----|
| One canonical Postgres Intelligence Spine | Yes (in code) |
| D1/Postgres ambiguity eliminated | Yes (no D1 exists) |
| Tests, typecheck, lint pass | Yes |
| Production build passes | See session record |
| Unauthenticated ingestion returns 401/403 not 500 | Fixed in code; **not yet deployed** |
| Real Vanta sender verified | **No — repo unavailable** |
| Real NIL Roster sender verified | **No — repo unavailable** |
| Both identities resolve to one canary athlete | **No — depends on senders + migration** |
| Graph/Passport/Momentum/Autopilot update live | **No — migration 0020 unapplied** |
| Auth and privacy checks pass live | **No — Clerk unconfigured** |
| Tested commit deployed to apex | **No** |

**Athlete Houze is not complete.**

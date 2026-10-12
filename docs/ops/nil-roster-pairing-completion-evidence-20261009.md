# NIL Roster authenticated pairing — completion evidence (2026-10-09)

**Overall gate: PARTIAL / NO-GO for enrolled production launch**  
Preview ESM crash is repaired. PR #11 CI disposable Auth/RLS + pairing-route tests PASS.  
Unified PR #10+#11+ledger-patch implementation is completed **locally** and synced into Athlete Houze `integrations/nil-roster-reporter/ledger-patch/`.  
**Push to `Rexfordd2/nil-biz-matcher` is blocked (HTTP 403)** for this Cloud Agent, so the reconciled branch cannot update PR #11 from this environment.

## Repository state inspected

| Item | Value |
|------|--------|
| Development branch (remote) | `feat/verified-nil-athlete-pairing-preview-20261009` @ `61a628dc467e7f10a1751ce5762bc0ffcaba8f11` |
| Local completion branch | `cursor/nil-pairing-completion-f5f6` @ `245984fe6ae61e0ff8b1f3cd66087f927a3823cf` (PR10 cherry-picks + ledger-patch unify; **unpushed**, 403) |
| PR #10 | OPEN — revision identity; CI SUCCESS historically |
| PR #11 | OPEN — preview pairing; latest CI SUCCESS |
| Issue #9 | OPEN — shared-access / 60-day requirements |
| Issue #12 | OPEN — preview 500; root cause ESM; GET now 405 |

## Preview runtime (Step 2)

Deployment: `https://athlete-ledger-4ce2mfi71-athleteledger.vercel.app` (SHA `61a628d`, athlete-ledger Preview)

| Request | Expected | Observed |
|---------|----------|----------|
| GET `/api/integrations/athlete-houze/connect` | 405 | **405** `Method not allowed` |
| GET `/api/integrations/athlete-houze/report` | 405 | **405** |
| POST connect without config | 503 | **503** `Pairing unavailable` |
| GET `/api/healthz` | 200 | **200**; `hasViteSupabaseUrl=false`, `hasViteSupabaseAnonKey=false` |
| GET status / disconnect | present once enrolled APIs ship | **404** on current PR #11 deploy (not yet on remote head) |
| Authenticated synthetic POST | 200 linked | **NOT RUN** — preview lacks disposable Supabase env + pairing HMAC secrets |

`athlete-ledger-beta` remains Vercel-auth protected / fail-closed for Houze secrets (correct).

Artifact: `/opt/cursor/artifacts/nil-preview-smoke.json`

## Disposable Supabase Auth/RLS (Step 3)

### GitHub Actions (authoritative for this gate)

| Workflow | Run | Head | Result |
|----------|-----|------|--------|
| NIL Roster CI | [37963247596](https://github.com/Rexfordd2/nil-biz-matcher/actions/runs/37963247596) | `61a628d` | **SUCCESS** |
| NIL disposable Supabase Auth/RLS proof | [37963247694](https://github.com/Rexfordd2/nil-biz-matcher/actions/runs/37963247694) | `61a628d` | **SUCCESS** |
| `.github/workflows/ci.yml` (push event) | 37963240424 | `61a628d` | FAILURE (empty jobs; path/trigger noise — not the NIL Roster CI gate) |

The disposable workflow starts local Docker Supabase (no production ref), runs `scripts/verify-nil-disposable-auth-postgrest.mjs` (real GoTrue A/B + PostgREST RLS), then `connect.disposable-auth.test.ts` against real bearer tokens.

### Local Cloud Agent VM

| Check | Result |
|-------|--------|
| `supabase start` | **BLOCKED** — `Error: timeout expired` in DB init (`pg` client) even with realtime disabled / CI CLI `2.84.2` |
| Disposable Postgres + SQL migrations incl. `20260910_*` | **PASS** — tables + RLS policies present (`127.0.0.1:55432`, not `duuvyyvfqbzozuhzlbek`) |
| Live local GoTrue containers | NOT RUN (CLI stack blocked) |

Artifact: `/opt/cursor/artifacts/nil-disposable-db-fingerprint.json`

## Identity pairing completion (Step 4)

Reconciled into one API surface (local + Athlete Houze ledger-patch):

| Capability | Status |
|------------|--------|
| One-time `AHNR-****-****` code | PASS (Houze issues; NIL redeems) |
| Explicit `athleteConsent` | PASS (strict body keys) |
| Server-side expiry / one-use | PASS (Houze `complete-link`) |
| HMAC-signed complete-link | PASS |
| Identity = GoTrue user id only | PASS |
| Replay / origin / public-mode deny | PASS (unit + preview-safe config) |
| Durable `athlete_houze_enrollments` | PASS (code + migration; needs apply on remote) |
| Status / disconnect / reconcile | PASS (code present locally + patch) |
| Outbox + revision A→B→A | PASS (PR10 semantics + enrolled outbox in patch) |
| `premiumAccessActive: false` | PASS |

PR #11 remote head still lacks PR #10 revision ancestry and durable enrollment routes — that is why this reconciliation was required.

## Official local suites on completion branch

| Check | Result |
|-------|--------|
| `npm test` | PASS — 303 passed, 2 skipped |
| `npm run verify:lint` (`tsc --noEmit`) | PASS |
| `npm run build:public` | PASS |
| Focused pairing/enrollment tests | PASS — 26/26 |

## Round-trip (Step 5)

| Step | Status |
|------|--------|
| AH sign-in → pairing code | NOT RUN (needs AH+NIL preview env wiring) |
| NIL redeem with real GoTrue | PASS in **CI disposable** tests; NOT RUN on Vercel preview |
| Opportunity A→B→A distinct revisions | PASS (unit); live PostgREST enrolled delivery NOT RUN |
| Retry idempotent | PASS (unit) |
| Disconnect denies further delivery | PASS (unit/code); live NOT RUN |
| Family B cannot use A connection | PASS in CI RLS proof; browser NOT RUN |

Connection acknowledgment does **not** activate a paid premium trial (`premiumAccessActive: false`).

## PASS / FAIL / BLOCKED matrix

| Requirement | Status |
|-------------|--------|
| Preview GET connect/report no longer 500 | **PASS** |
| Preview POST uncontrolled 500 eliminated | **PASS** (controlled 503 without config) |
| Preview authenticated pairing 200 | **BLOCKED** — missing Preview Supabase + HMAC env (issue #12 remaining) |
| CI disposable GoTrue A/B + RLS | **PASS** ([37963247694](https://github.com/Rexfordd2/nil-biz-matcher/actions/runs/37963247694)) |
| CI pairing-route real Auth tests | **PASS** (same workflow) |
| Local supabase CLI start | **BLOCKED** (VM init timeout) |
| Unified PR10+PR11+enrollment API | **PASS** locally + AH ledger-patch; **BLOCKED** remote push |
| Durable outbox on remote branch | **BLOCKED** (push 403) |
| Full AH↔NIL↔AH browser round trip | **NOT RUN** |
| Production / billing / real athletes | Not touched |

## Precise next actions

1. **Grant write access** to `Rexfordd2/nil-biz-matcher` for this agent (or apply `integrations/nil-roster-reporter/ledger-patch/` from a write-capable machine onto `feat/verified-nil-athlete-pairing-preview-20261009`).
2. Configure **Preview-only** disposable Supabase (`VITE_SUPABASE_URL` / anon key) + `NIL_ROSTER_PREVIEW_DATABASE_ASSERTION=confirmed_non_production` + pairing HMAC URL/secret; **rebuild** Preview (Vite embeds public env).
3. Point `ATHLETE_HOUZE_PAIRING_URL` at an isolated Athlete Houze preview `complete-link` endpoint (not athletehouze.com).
4. Re-smoke: GET 405, unauth POST 401/503, bad origin 403, synthetic authenticated POST `linked` with `premiumAccessActive:false`.
5. Run two-family browser + opportunity A→B→A enrolled delivery before any merge.

## Delivery locations

- Athlete Houze patch (pushed with this evidence): `integrations/nil-roster-reporter/ledger-patch/`
- Local NIL branch (unpushed): `cursor/nil-pairing-completion-f5f6`
- Apply instructions: `integrations/nil-roster-reporter/LEDGER_PATCH.md`

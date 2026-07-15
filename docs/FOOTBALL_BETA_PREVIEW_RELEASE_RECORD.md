# Football Beta — Remote Preview Release Record

**Classification:** Isolated Cloudflare preview only — **not** production.  
**Created:** 2026-07-15  
**Updated:** 2026-07-15 (Clerk auth foundation on tip; ownership not deployed)  
**This document never contains secrets, connection strings, or private athlete information.**

### Clerk authentication foundation (post-`4015172`)

| Field | Value |
|-------|--------|
| Package | `@clerk/nextjs@7.5.18` |
| Env loader | `run-with-preview-env.ts` → `.env.preview.local` |
| Interception | `src/middleware.ts` Edge (canary routes only; OpenNext Cloudflare) |
| Ownership | **Not implemented** |
| Production Worker / DNS / DB | Untouched by this phase |
| Detail | `docs/AUTH_PROVIDER_SETUP_STATUS.md` |

---

## Candidate

| Field | Value |
|-------|--------|
| Branch | `feat/mvp-static-shell` |
| Starting SHA | `9ac92136c87792d5d0412a111d9732e9219abe47` |
| Final deployed code SHA | `9ac92136c87792d5d0412a111d9732e9219abe47` (docs commit after deploy does not change Worker code unless redeployed) |
| Remote match | Local HEAD = `origin/feat/mvp-static-shell` at deploy time |
| Working tree at deploy | Clean |

---

## Deployment

| Field | Value |
|-------|--------|
| Preview Worker | `athlete-houze-football-beta-preview` |
| Preview URL | `https://athlete-houze-football-beta-preview.athlete-houze.workers.dev` |
| Code deployment version | `640c9abb-d0c3-4a35-a6a6-c78b38f0d519` |
| Code deployment time (UTC) | 2026-07-15T15:25:04Z (deploy command finished) |
| Latest Worker version after secrets | `e050f26a-3646-43f7-98e1-fbf237f17160` (secret-change chain; code SHA unchanged) |
| Cloudflare classification | Preview Worker on workers.dev only |
| Custom domains | **None** |
| Production routes | **None** on preview |
| `SITE_URL` | Set on preview Worker only to the workers.dev URL above |
| Production Worker | `athlete-houze` tip remained `309aae47-5090-4d7f-8ef0-f4b8a65a700f` (2026-07-10) — **unchanged** |

### Rollback / removal

```powershell
npx wrangler delete --config wrangler.preview.jsonc --name athlete-houze-football-beta-preview
```

Does not affect production Worker, production database, DNS, apex, or www.

---

## Preview database

| Field | Value |
|-------|--------|
| Provider | Neon (Postgres) |
| Project | `athlete-houze-football-beta-preview` (`broad-smoke-50912630`) |
| Database | `athlete_houze_football_beta_preview` |
| Branch | `main` (`br-dry-salad-attu9laa`) |
| Host family (non-secret) | `ep-spring-base-atxgcqmq` |
| Schema posture | Journal head `0017_privacy_consent_and_dsar` present via preview-only prepare |
| Athlete Graph tables | Present (persistence matrix PASS before deploy) |
| Support-team tables | Present |
| Consent / audit tables | Present |
| Recruiting-session persistence | Present (`RECRUITING_BOARD_SESSION_STORE=db`) |
| Preview test data | Labeled `preview-qa-*` synthetic rows only |
| Production data copied | **No** |
| Production database touched | **No** |

**Schema warning (required):**

> Preview schema was created using the documented preview-only schema push and seed process because the historical migration chain fails at 0003 on an empty database. This is not approved for production.

No additional schema push was run during this remote deploy (code and preview DB already aligned).

---

## Secret / configuration notes

1. OpenNext deploy logged “Using secrets defined in `.dev.vars`”.
2. Preview Worker secrets were immediately overwritten from gitignored `.env.preview.local` only (preview Neon family), including `SITE_URL` and legal version keys for private-save QA.
3. Production Worker secrets were **not** modified.
4. Public health payload hard-codes `dbReachable: false` in `src/lib/athlete-houze/health.ts` — do not treat that field as live connectivity proof. Observed `/api/healthz`: `ok:true`, `appMode:preview`, `dbConfigured:true`.

---

## Release gates (pre-deploy)

| Command | Exit code | Result | Notes |
|---------|-----------|--------|-------|
| `npm run typecheck` | 0 | Pass | |
| `npm run lint` | 0 | Pass | 3 pre-existing warnings |
| `npm test` | 0 | Pass | 806 pass / 1 skip |
| `npm run test:recruiting-engine` | 0 | Pass | 6 pass / 1 skip |
| `npm run build` | 0 | Pass | |
| `npm run build:sites:preview` | 0 | Pass | Scrubbed traced `tools/` |
| `npm run predeploy:preview` | 0 | Pass | 20/20 isolation + infra |

---

## Route verification (remote preview URL)

| Route | Status | Result |
|-------|--------|--------|
| `/` | 200 | Pass |
| `/football` | 200 | Pass |
| `/investors` | 200 | Pass |
| `/dashboard/recruiter-map` | 307 → `/dashboard/recruiting-board` | Pass |
| `/dashboard/recruiting-board` | 200 | Pass |
| `/api/healthz` | 200 `ok:true`, `appMode:preview`, no secrets | Pass |
| nonexistent route | 404 | Pass |
| `/dashboard/demo`, `/dashboard/deployment`, `/pilot-proof`, `/gtm-proof`, `/dev/health` | 404 | Pass for operator denial (`ENABLE_OPERATOR_UI=false`) |

---

## Remote scripts

| Command | Exit | Result | Notes |
|---------|------|--------|-------|
| `SITE_URL=<preview> npm run smoke:preview` | 0 | Pass | HTTP reachability |
| `npm run deployment:smoke` | 0 | Pass | Ran against **local** shell env (not remote Worker) |
| `SITE_URL=<preview> npm run external:qa:live` | 1 | Fail | See classification below |
| `SITE_URL=<preview> npm run launch:check` | 1 | Fail | Failed on nested `external:qa` |

### `external:qa` classification

| Finding | Classification |
|---------|----------------|
| `/investors` “raw contact / PII” | Non-blocking scanner hit on placeholder `you@firm.com` |
| Unlabeled demo athlete copy on `/dashboard`, `/dashboard/passport` | Known labeling limitation — not live youth PII |
| Operator/demo internal routes 404 | Expected for preview kill switches — security Pass |
| Live recruiting engine fetch fail | Configuration — non-prod engine unreachable (`Build service is temporarily unavailable`) |

---

## Smoke-test matrix (61 steps)

Legend: **PASS** / **FAIL** / **NOT VERIFIED**. Untested interactive private flows remain **NOT VERIFIED** (never converted to PASS).

### A. Public football experience

| # | Expected | Actual | Result | Severity | Evidence / notes |
|---|----------|--------|--------|----------|------------------|
| 1 | Homepage 200 | 200 brand landing | PASS | None | Browser + curl |
| 2 | `/football` 200 | 200 lead magnet | PASS | None | Browser + curl |
| 3 | Start intake | Step 1 form opened | PASS | None | Browser CTA |
| 4 | Complete intake | Completed step 5 review | PASS | None | Form through Build board |
| 5 | Recruiting-stage diagnosis | Not produced — engine unavailable | NOT VERIFIED | Major | Honest failure shown instead |
| 6 | ≤3 initial actions | Not produced — engine unavailable | NOT VERIFIED | Major | |
| 7 | Real opportunity or honest empty | Honest engine-unavailable message | PASS | None | “Build service is temporarily unavailable… we never invent schools.” |
| 8 | No fictional fallback school | No invented schools on failure | PASS | None | Same copy + public disclaimer |
| 9 | No raw contact lake | Public pages show no mailto/tel/sms | PASS | None | Content probe |
| 10 | No internal repo path | No filesystem paths on public HTML | PASS | None | Content probe |

### B. Save and durability

| # | Result | Notes |
|---|--------|-------|
| 11–18 | NOT VERIFIED | Save Board / auth / guardian / multi-session durability not completed on remote preview in this pass |

### C. Recruiting Board conversion

| # | Result | Notes |
|---|--------|-------|
| 19 | PASS | `/dashboard/recruiting-board` 200 |
| 20–27 | NOT VERIFIED / partial | Board/plan/drafts routes 200; “next action” language present; full shortlist/compare interaction not completed without engine package |

### D. Progressive profile and Journey

| # | Result | Notes |
|---|--------|-------|
| 28–30 | NOT VERIFIED | Progressive ask save not completed remotely |
| 31–32 | PASS | `/dashboard/journey` 200; all eight domain labels present |
| 33 | PASS | Onboarding/empty domain language present — no fake numeric scores observed |
| 34–35 | NOT VERIFIED | Journey-to-recruiting effect and private-detail filtering need deeper interaction |

### E. Support team and permissions

| # | Result | Notes |
|---|--------|-------|
| 36–40 | NOT VERIFIED | Invitation create/accept/revoke not exercised remotely (DB matrix PASS earlier offline) |
| 41 | PASS | Operator routes denied (404) without operator authorization |
| 42 | NOT VERIFIED | Parent outreach impersonation path not exercised |

### F. Outreach and Passport

| # | Result | Notes |
|---|--------|-------|
| 43–46 | PARTIAL | `/dashboard/recruiting-board/drafts` 200; no `mailto:`/`sms:`/`tel:` / auto-send copy in sampled HTML |
| 47–48 | PARTIAL | Invalid share token → 404; full Passport privacy interaction not completed |

### G. Investor and UX

| # | Result | Notes |
|---|--------|-------|
| 49 | PASS | `/investors` 200 |
| 50–51 | PASS | Evidence-controlled labels shown (“No invented revenue… Traction metrics remain not yet proven”) |
| 52–53 | PASS | Narrow viewport (~285–390px): no horizontal `scrollWidth` overflow on `/investors` |
| 54 | PARTIAL | Keyboard instructions present on investors page; full focus audit not completed |
| 55–56 | NOT VERIFIED | Sign-out / private-route lockout not completed |

### H. Failure behavior

| # | Result | Notes |
|---|--------|-------|
| 57 | PASS | Engine unavailable exercised via football Build board against unreachable preview engine |
| 58 | PASS | Intake profile summary remained on screen after failure |
| 59 | PASS | Retry offered (Build board remains) |
| 60–61 | PASS / partial | Failure path explicitly refuses invented schools; interactive zero-safe-target with live engine package still blocked by engine config |

---

## Fixes made during this pass

| Fix | Type | Notes |
|-----|------|-------|
| Overwrite preview Worker secrets from `.env.preview.local` | Configuration | Prevents `.dev.vars` production Neon host family from remaining after OpenNext deploy |
| Set preview `SITE_URL` | Configuration | Preview workers.dev URL only |

No application code changes. No production migration changes.

---

## Known limitations

1. Historical empty-database migration chain fails at `0003` — preview used push+seed+stamp only.
2. Demo / soft AuthN only — not youth AuthN replacement.
3. Counsel-approved legal body still pending for production claims.
4. Live non-production recruiting engine unreachable (`fetch failed` / build service unavailable).
5. OpenNext + `.dev.vars` can bind wrong DB to a new preview Worker — always overwrite from `.env.preview.local` before smoke.
6. Sticky football CTA overlay still interferes with some native browser clicks (CDP used for mid-intake).
7. Full Save Board / support-team interactive matrix not completed in this remote pass.

---

## Production blockers (unchanged)

1. Historical migration-chain defect at `0003` on empty DB — **not** solved by preview schema push.
2. Full AuthN for youth athletes.
3. Counsel-approved Privacy/Terms content + legal readiness for public private-save claims.
4. Apex / www DNS cutover and production Worker deploy (explicitly **not** done here).
5. Production application of `0015`–`0017` via an approved production migration process.
6. Reachable non-production recruiting engine for live diagnosis smoke.

---

## Production impact confirmation

| Item | Modified? |
|------|-----------|
| Production Worker | **NO** |
| Production database | **NO** |
| DNS | **NO** |
| Apex (`athletehouze.com`) | **NO** |
| www | **NO** |

---

## Verdict

**PREVIEW PASSED — PRIVATE DEMO ONLY**

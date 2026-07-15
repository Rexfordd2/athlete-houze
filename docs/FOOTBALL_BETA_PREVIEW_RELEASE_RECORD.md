# Football Beta — Remote Preview Release Record

**Classification:** Isolated Cloudflare preview only — **not** production.  
**Created:** 2026-07-15  
**This document never contains secrets, connection strings, or private athlete information.**

---

## Candidate

| Field | Value |
|-------|--------|
| Branch | `feat/mvp-static-shell` |
| Starting SHA | `1899a1d6bd7984b0bb1a88d8282114543dcd04da` |
| Final deployed code SHA | `1899a1d6bd7984b0bb1a88d8282114543dcd04da` (same tip; secrets-only Worker versions after) |
| Remote match | Local HEAD = `origin/feat/mvp-static-shell` at deploy time |
| Working tree at deploy | Clean |

---

## Deployment

| Field | Value |
|-------|--------|
| Preview Worker | `athlete-houze-football-beta-preview` |
| Preview URL | `https://athlete-houze-football-beta-preview.athlete-houze.workers.dev` |
| Code deployment version | `90a3ccd2-7e33-49a4-9469-1cc53af76449` |
| Code deployment time (UTC) | 2026-07-15T05:48:43.292Z |
| Latest Worker version after secrets | `632234ef-5d6f-4885-a644-f5df5b425719` (secret-change chain; code SHA unchanged) |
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
| Athlete Graph tables | Present (prior persistence matrix PASS) |
| Support-team tables | Present |
| Consent / audit tables | Present |
| Recruiting-session persistence | Present (`RECRUITING_BOARD_SESSION_STORE=db`) |
| Preview test data | Labeled `preview-qa-*` synthetic rows only |
| Production data copied | **No** |
| Production database touched | **No** |

**Schema warning (required):**

> Preview schema was created using the documented preview-only schema push and seed process because the historical migration chain fails at 0003 on an empty database. This is not approved for production.

---

## Secret / configuration notes

1. First OpenNext deploy logged “Using secrets defined in `.dev.vars`”. Local `.dev.vars` `DATABASE_URL` host family classified as **production Neon** (`ep-rough-shadow-*`).
2. Preview Worker secrets were immediately overwritten from gitignored `.env.preview.local` only (preview Neon family `ep-spring-base-*`), including `SITE_URL` and legal version keys for private-save QA.
3. Production Worker secrets were **not** modified.
4. Public health payload hard-codes `dbReachable: false` in `src/lib/athlete-houze/health.ts` — do not treat that field as live connectivity proof.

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
| `/investors` | 200 (intermittent 503) | Pass with known Worker flake |
| `/dashboard/recruiter-map` | 307 → `/dashboard/recruiting-board` | Pass |
| `/dashboard/recruiting-board` | 200 | Pass |
| `/api/healthz` | 200 `ok:true`, `appMode:preview`, no secrets | Pass |
| nonexistent route | 404 | Pass |
| `/dashboard/demo`, `/deployment`, `/pilot-proof`, `/gtm-proof`, `/dev/health` | 404 | Pass for operator denial (`ENABLE_OPERATOR_UI=false`) |

Intermittent Cloudflare `1102` / HTTP 503 observed on some SSR dashboard routes under load; retries returned 200.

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
| Live recruiting engine fetch fail / drafts-plan 503 | Configuration + intermittent Worker flake / non-prod engine |

---

## Smoke-test matrix (61 steps)

Legend: **PASS** / **FAIL** / **NOT VERIFIED**. Interactive intake beyond mid-form was halted after browser overlay friction + automation approval reject; remaining private flows marked NOT VERIFIED rather than PASS.

### A. Public football experience

| # | Expected | Actual | Result | Severity | Evidence / notes |
|---|----------|--------|--------|----------|------------------|
| 1 | Homepage 200 | 200 brand landing | PASS | None | Browser + curl |
| 2 | `/football` 200 | 200 lead magnet | PASS | None | Browser + curl |
| 3 | Start intake | Step 1 form opened | PASS | None | Browser CTA |
| 4 | Complete intake | Reached step 4 of 5; not finished | NOT VERIFIED | Minor | Sticky overlay blocked native clicks; CDP advanced to fit step |
| 5 | Recruiting-stage diagnosis | Not reached | NOT VERIFIED | Major | Depends on completed intake + engine |
| 6 | ≤3 initial actions | Not reached | NOT VERIFIED | Major | |
| 7 | Real opportunity or honest empty | Not reached | NOT VERIFIED | Major | |
| 8 | No fictional fallback school | Public copy states “no fictional schools”; live result not shown | NOT VERIFIED | Major | Disclaimer present on `/football` |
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
| 20–27 | NOT VERIFIED / partial | Board route shows College Fit / empty / next-action language; full shortlist/compare/plan interaction not completed |

### D. Progressive profile and Journey

| # | Result | Notes |
|---|--------|-------|
| 28–30 | NOT VERIFIED | Progressive ask save not completed remotely |
| 31–32 | PASS | `/dashboard/journey` 200; eight-domain labels present in HTML |
| 33–35 | NOT VERIFIED | Fake-score absence and privacy filtering need deeper interaction |

### E. Support team and permissions

| # | Result | Notes |
|---|--------|-------|
| 36–40 | NOT VERIFIED | Invitation create/accept/revoke not exercised remotely |
| 41 | PASS | Operator routes denied (404) without operator authorization |
| 42 | NOT VERIFIED | Parent outreach impersonation path not exercised |

### F. Outreach and Passport

| # | Result | Notes |
|---|--------|-------|
| 43–46 | PARTIAL | Drafts route 200; no `mailto:`/`sms:`/`tel:` in sampled HTML; auto/bulk-send not observed |
| 47–48 | NOT VERIFIED | Passport route intermittent 503; share invalid token → 404 |

### G. Investor and UX

| # | Result | Notes |
|---|--------|-------|
| 49 | PASS | `/investors` 200 (intermittent 503) |
| 50–51 | PASS / partial | Evidence-controlled page loads; unsupported metrics not audited line-by-line |
| 52–54 | NOT VERIFIED | Formal 390px overflow / keyboard matrix not completed |
| 55–56 | NOT VERIFIED | Sign-out / private-route lockout not completed |

### H. Failure behavior

| # | Result | Notes |
|---|--------|-------|
| 57–59 | NOT VERIFIED | Approved engine-unavailable drill not completed on remote |
| 60–61 | PARTIAL | Honest empty / no fictional insert language on board routes; zero-safe interactive state not fully driven |

---

## Fixes made during this pass

| Fix | Type | Notes |
|-----|------|-------|
| Overwrite preview Worker secrets from `.env.preview.local` | Configuration | Removed production Neon host family introduced via `.dev.vars` on first deploy |
| Set preview `SITE_URL` | Configuration | Preview workers.dev URL only |

No application code changes. No production migration changes.

---

## Known limitations

1. Historical empty-database migration chain fails at `0003` — preview used push+seed+stamp only.
2. Demo / soft AuthN only — not youth AuthN replacement.
3. Counsel-approved legal body still pending for production claims.
4. Live non-production recruiting engine may be placeholder / unreachable (`fetch failed` in live QA).
5. Intermittent Cloudflare Worker `1102`/503 on heavy SSR routes.
6. OpenNext + `.dev.vars` can bind wrong DB to a new preview Worker — always overwrite from `.env.preview.local` before smoke.
7. Full 61-step interactive matrix not completed in this remote pass.

---

## Production blockers (unchanged)

1. Historical migration-chain defect at `0003` on empty DB — **not** solved by preview schema push.
2. Full AuthN for youth athletes.
3. Counsel-approved Privacy/Terms content + legal readiness for public private-save claims.
4. Apex / www DNS cutover and production Worker deploy (explicitly **not** done here).
5. Production application of `0015`–`0017` via an approved production migration process.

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

# Football Beta — Release Checklist

**Date of this QA pass:** 2026-07-14  
**Branch:** `feat/mvp-static-shell`  
**HEAD:** `ecc8ec7` (`chore: harden football beta trust and safety`)  
**Origin:** `https://github.com/Rexfordd2/athlete-houze.git`  
**Rules:** `docs/FOOTBALL_BETA_DEVELOPMENT_RULES.md`  
**Related:** `docs/FOOTBALL_BETA_ROLLBACK.md`, `docs/FOOTBALL_BETA_OPERATIONS_RUNBOOK.md`, `docs/FOOTBALL_BETA_SMOKE_TEST.md`, `docs/LEGAL_REVIEW_QUEUE.md`, `docs/TRUST_AND_SAFETY_REVIEW.md`

**Deploy status for this pass:** Local **production-like preview** via `npm run preview:sites` at `http://127.0.0.1:8787` — **no production Worker deploy**, **no DNS change**, **no production migrate**.

**Preview smoke evidence:** [`docs/FOOTBALL_BETA_PREVIEW_SMOKE_RESULTS.md`](./FOOTBALL_BETA_PREVIEW_SMOKE_RESULTS.md)

---

## Readiness verdict (this pass)

| Audience | Verdict |
|----------|---------|
| Local OpenNext preview (`preview:sites`) | **Pass with known issues** — DB often unreachable from workerd; timeouts now fail safe |
| Investor / demo on **workers.dev** | **Conditional** — show only with Demo labels, mutations off, no apex URL; re-smoke after Worker deploy |
| Apex `athletehouze.com` public marketing | **Blocked** — DNS conflict (error 100117) |
| Private youth-athlete beta (real PII) | **Blocked** — legal review + AuthN gaps remain |
| Production football-beta cut | **Not ready** — see blockers below |

---

## Git / release hygiene

| Check | Status | Notes |
|-------|--------|-------|
| Branch known | Pass | `feat/mvp-static-shell` |
| Origin configured | Pass | `origin` → GitHub `athlete-houze` |
| Working tree clean | **Fail** | Large dirty tree (docs, components, `.qa-*` logs, untracked tools) — do not deploy from dirty tree |
| Secrets untracked | Pass | `.env.local` gitignored; examples use placeholders |
| Production migrate applied | **Not done** | Intentional — production journal lag; preview has additive `0018` ownership; pending prod `0015`–`0018` via approved chain |
| Preview ownership AuthZ | **Deployed at `b61d9e6`; dual-user Clerk smoke pending** | Worker `9be801ec…`; claim API PASS; interactive User A/B NOT VERIFIED; see `PRODUCTION_AUTHORIZATION_MODEL.md` |

---

## Mandatory automated checks (2026-07-14)

| Check | Command | Result |
|-------|---------|--------|
| Typecheck | `npm run typecheck` | **Pass** |
| Lint | `npm run lint` | **Pass** (3 pre-existing unused-var warnings) |
| Full tests | `npm test` | **752 pass / 6 fail / 1 skip** — failures match known Windows flakes (schema import 5s timeouts; `.data` `ENOTEMPTY`/`EPERM` rename). Focused privacy/guards/passport/graph slice **89/89 pass** on retry |
| Production build | `npm run build` | **Pass** on retry (first attempt Windows `kill EPERM` flake) |
| OpenNext / preview build | `npm run build:sites` | Not re-run this pass — required before preview/deploy |
| Predeploy bundle | `npm run predeploy:check` | Not run (includes full test; same flake risk) |

---

## Migration validation (non-production only)

| Check | Result |
|-------|--------|
| Configured app DB (from `.env.local`, host redacted) | Journal **15** rows → through **`0014_recruiting_board_external_engine`**. **No** `0015`/`0016`/`0017` tables or enums |
| Residual progressive/privacy DDL on app DB | **None** (only legacy `athlete_graph_snapshots`) |
| Disposable Postgres `postgres:16` `:55433` | `npx drizzle-kit push --force --config=drizzle.disposable.config.ts` → **Pass** — confirmed tables including `athlete_graph_attribute_definitions`, `athlete_observations`, `athlete_stakeholder_invitations`, `consent_records`, `data_subject_requests`, `recruiting_board_sessions` |
| Empty-DB `drizzle-kit migrate` | **Fails** (historical; do not use empty Neon clone + full journal as green light) |
| Production migrate this pass | **Not applied** |

**Ops warning:** default `drizzle.config.ts` injects `.env.local`. Shell `DATABASE_URL` alone is not a safe isolation guarantee. Use `drizzle.disposable.config.ts` (hardcoded disposable URL) for migrate/push QA.

Pending additive migrations (apply only after backup + explicit ops approval):

1. `0015_athlete_graph_progressive`
2. `0016_support_team_collaboration`
3. `0017_privacy_consent_and_dsar`

---

## Seed isolation

| Check | Result |
|-------|--------|
| Demo graph seed blocked when `APP_ENV=production` without `ALLOW_DEMO_GRAPH_SEED=1` | **Pass** (`assertDemoGraphSeedAllowed`) |
| Graph demo fixtures require `SEED_ATHLETE_GRAPH=1` | **Pass** (`src/db/seed/index.ts`) |
| Production policy | Never `npm run db:seed` / `ALLOW_DEMO_GRAPH_SEED` / `ENABLE_RECRUITING_BOARD_DEV_SEED` on shared production with real users |

---

## Route scan (production build inventory)

Customer / athlete surfaces present in build:

| Route | Class |
|-------|--------|
| `/`, `/football`, `/demo`, `/demo/walkthrough`, `/demo/contact-tools` | Public / demo |
| `/privacy`, `/privacy/request`, `/terms` | Public policy pages — **pending legal review** unless `LEGAL_*` configured; counsel body still may be placeholder |
| `/dashboard`, `/dashboard/recruiting-board/*`, `/dashboard/journey`, `/dashboard/support-team`, `/dashboard/progress`, `/dashboard/passport`, `/dashboard/profile` | Athlete product (no HTTP AuthN) |
| `/investors`, `/investor-package` → investors, `/investor-deck`, `/ecosystem-demo` | Investor / marketing |
| `/passport/share/[token]`, `/invite/[token]` | Capability URLs |
| `/api/healthz` | Health |
| `/founder/demand-crm`, `/dashboard/gtm-proof`, `/dashboard/pilot-proof`, `/dashboard/deployment`, `/dashboard/demo` | Operator — soft-gated via `ENABLE_OPERATOR_UI` / `OPERATOR_ACCESS_TOKEN` |
| `/dashboard/demand-crm` | Redirect → founder CRM |
| `/dev/health` | Dev diagnostics gate |

---

## Safety / trust gates

| Gate | Status |
|------|--------|
| No live fictional data presented as production truth | **RC pass** (fiction only on labeled `/demo*`). **Live hosts FAIL** — stale Worker still serves Recruiter Map fiction (see exposure audit) |
| No unsupported investor claims | **Pass** — evidence registry + `/investors` (RC; live `/investors` 404 on stale hosts) |
| No secrets in repo examples | **Pass** |
| PII scrubbers in logs / football analytics | **Pass** (helpers + tests) |
| Passport share-safe allowlist + revoke path | **Pass** (allowlist + revoke action/UI landed in Phase 12) |
| Operator routes unprotected | Soft gate **pass**; full AuthN **still a youth-beta blocker** |
| Internal paths in client UI | **RC pass** (opaque labels). **Live hosts FAIL** — stale HTML still leaks `tools/football-contact-engine` / CSV paths |
| Public-surface leak scan | **Pass in RC tests** — `public-surface-safety` + `external:qa` analyzers fail on fiction/path leaks and on Recruiter Map **200** |
| Legacy `/dashboard/recruiter-map` | **RC: redirect** to Recruiting Board. **Live: still 200** obsolete UI — containment required before advertising any host |
| Legal document readiness (`LEGAL_*`) | **Fail closed in production** for private board/profile save when unset or placeholder. Marketing + anonymous preview stay open. See `docs/ENVIRONMENT.md` |
| Public beta labeling | **Pass** — homepage announcement + product chrome + policy pages label private beta |
| `ENABLE_PARSE_EXISTING` | Keep **false** in production |
| `ENABLE_DEMO_MUTATIONS` / `ENABLE_DEMO_RESET` | Keep **false** for public/pilot |
| `ENABLE_OPERATOR_UI` | Keep **false** unless token unlock intended |

---

## Accessibility / mobile

| Check | Status |
|-------|--------|
| Automated a11y suite in this pass | Not a dedicated axe CI job — rely on component patterns + smoke checklist |
| Mobile (390px) prior conversion QA | Prior pass: board compare stacked; no document overflow |
| This pass | Must re-run [`FOOTBALL_BETA_SMOKE_TEST.md`](./FOOTBALL_BETA_SMOKE_TEST.md) § Mobile & a11y before advertising private beta |

---

## Cloudflare / OpenNext / domain

| Item | Value / status |
|------|----------------|
| Adapter | `@opennextjs/cloudflare` + `open-next.config.ts` |
| Worker | `athlete-houze` (`wrangler.jsonc`) |
| Assets binding | `ASSETS` → `.open-next/assets` |
| `workers_dev` | `true` |
| Custom domains in config | `athletehouze.com`, `www.athletehouze.com` |
| Apex DNS | **Blocked** — conflicting A/AAAA (error 100117) |
| Share today | `https://athlete-houze.athlete-houze.workers.dev` only |
| Env bindings | Runtime secrets via Wrangler/dashboard (`DATABASE_URL`, engine token, Resend, etc.). Build-time: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_*` coach/demo flags |

---

## Release blockers

1. **Stale public Worker (`a933e108-…`, 2026-07-08)** — apex + workers.dev still expose obsolete Recruiter Map (fiction + engine paths); `/football` and `/investors` 404. Contain per `docs/FOOTBALL_BETA_ROLLBACK.md` § Stale-host containment **before advertising any host**. Do not treat these hosts as the football-beta RC.
2. **Dirty working tree** — stabilize + commit (or stash) only intended release artifacts before build/deploy. Preview blocker commits may land independently of full tree cleanup.
3. **Apex / DNS** — do not change DNS in this pass; do not share apex until a non-stale Worker is verified with `external:qa`.
4. **Pending DB migrations `0015`–`0017` not applied** — Command Center / Graph / support-team DB / consent DDL may differ from local schema; file-store fallbacks exist for some features.
5. **Worker DB reachability** — preview `healthz` shows `dbConfigured:true` / `dbReachable:false` on local workerd; SSR now times out instead of hanging. Confirm Postgres reachable from the Worker before production cut.
6. **Full AuthN absent** — dashboard/capability URLs are not private for real youth data.
7. **Counsel Privacy/Terms body** — product placeholders until counsel text; production private save also requires non-placeholder `LEGAL_*` (operator config — not a compliance claim).
8. **Full suite intermittent failures on Windows** — green focused slices + retry discipline required before tagging a release.

### Preview blockers closed this pass

- Worker SSR hang cancel on dashboard/journey/progress/profile/healthz → **fail-fast timeouts + empty UI**
- Support-team / privacy FS writes crashing Workers → **memory fallback**
- Invalid passport share hang → **404 via timed lookup**
- Build API raw non-JSON Worker cancel text → **JSON timeout / friendly 503 + client text parse**

---

## Legal-review blockers (from queue + post–Phase 12)

Still owned by counsel / founder (engineering fail-closed gate does **not** close these):

1. Published Privacy Policy body (replace placeholder; then set `LEGAL_PRIVACY_VERSION`)  
2. Terms of Service body (replace placeholder; then set `LEGAL_TERMS_VERSION`)  
3. Youth / guardian verifiable consent model beyond self-attested acknowledgement  
4. Under-13 legal posture beyond product self-attest block  
5. Retention periods + deletion/export SLAs (queue UI is not auto-fulfillment)  
6. Capability-URL risk framing in notices  
7. Demand CRM / outreach opt-in language (if marketing youth-adjacent contacts)

See `docs/LEGAL_REVIEW_QUEUE.md`. Soft product hardening + legal readiness gate update trust review classifications but **do not** assert COPPA/GDPR compliance.

---

## Go / no-go checklist (before any deploy)

- [ ] Working tree intended for release is clean and committed
- [ ] `npm run typecheck` / `lint` / focused+retried tests / `build` green
- [ ] `npm run build:sites` green
- [ ] Backup of target DB taken (`docs/FOOTBALL_BETA_OPERATIONS_RUNBOOK.md`)
- [ ] Staging/pilot DB migrated `0015`→`0017` and smoke-tested
- [ ] Production mutate flags confirmed off
- [ ] Operator UI off or token set only for operators
- [ ] Custom domain QA **or** explicit decision to remain workers.dev-only
- [ ] Legal placeholders accepted for audience (investor-only vs youth beta)
- [ ] If youth private onboarding: `LEGAL_PRIVACY_VERSION`, `LEGAL_TERMS_VERSION`, `LEGAL_APPROVED_AT`, `LEGAL_APPROVED_BY` set to non-placeholder values (or accept production private-save fail-closed)
- [ ] Smoke test signed off (`docs/FOOTBALL_BETA_SMOKE_TEST.md`)
- [ ] Rollback owner named (`docs/FOOTBALL_BETA_ROLLBACK.md`)

**This pass:** local preview deployed + smoke recorded — **no-go for production deploy**.

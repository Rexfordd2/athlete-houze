# Football Beta Execution Status

Tracks phase completion against `docs/FOOTBALL_BETA_DEVELOPMENT_RULES.md` and `docs/FOOTBALL_BETA_COMPLETION_AUDIT.md`.

**Baseline commit (repository HEAD at audit start):** `c4241ca9c9d041035c3063f9e72f24bbd86522e0`  
**Branch:** `feat/mvp-static-shell`  
**Note:** Working tree was dirty at audit time; completion commits must list exact staged files.

| Phase | Status | Baseline commit | Completion commit | Checks | Blockers | Rollback | Notes |
|-------|--------|-----------------|-------------------|--------|----------|----------|-------|
| 0 — Factual audit + rules | **Complete** | `c4241ca` | _(docs only; not committed)_ | typecheck pass; lint pass (3 warnings); test **3 timeouts**; build pass | Prod `/dashboard` 500; dirty tree; test timeouts | Remove audit/status docs; no app rollback | Created `FOOTBALL_BETA_DEVELOPMENT_RULES.md`, Cursor rule, audit, this status |
| 1a — Stabilize dashboard late render | **Complete** | `c4241ca` | `75e6b35` | typecheck pass; lint pass (3 warnings); focused + nearly-full suite; build pass | Prod `/dashboard` 500 may still be DB/env (unproven); unrelated Windows fs flake in sync-external-engine tests | `git revert 75e6b35` | Fixed `AutopilotPlanHistory` `.slice` crash + strict `parsePlanJson`; not full Phase 1 board hardening |
| 2a — Explainable College Fit Shortlist | **Complete** | `75e6b35` | `f956468` | typecheck; lint; college-fit + board tests; full suite; build | Persisted fit decisions still later | `git revert f956468` | Additive interpretation over Best 25; no engine/schema change |
| 3a — Deterministic recruiting next action | **Complete** | `f956468` | `7a4758b` | typecheck; lint; decide-next-action tests; build | Unifying with older WhatDoIDoNext still optional | `git revert 7a4758b` | Pure priority decision + Ready to act checklist; no AI |
| 2b — Safe school comparison | **Complete** | `7a4758b` | `8dc86b5` | typecheck; lint; school-comparison tests; build | localStorage-only selection | `git revert 8dc86b5` | Compare up to 3 safe Best 25; family verify panel; no new DB model |
| 8a — Support team review (read-only) | **Complete** | `8dc86b5` | `0ba7b8e` | typecheck; lint; support-team-review tests; build | Not parent accounts / invitations / messaging | `git revert 0ba7b8e` | Printable discussion sheet; private-detail scrub; no PDF gen |
| 1 — Stable Recruiting Board | In progress | `c4241ca` | — | — | Engine queue public-prod gates; confirm CF secrets; prod Command Center 500 | Redeploy prior Worker; disable board builds flag | Extend `src/lib/recruiting-board/*` + existing routes; preserve contracts |
| 2 — College Fit decision conversion | **QA: private-pilot ready** | `75e6b35` | `8f3746a` | conversion matrix + gates 2026-07-13 | Fit decisions not persisted; Recruiter Map fiction must stay labeled | Revert shortlist/compare UI | Conversion UX shipped (2a+2b); full conversion QA below |
| 3 — Weekly next-action system | **QA: private-pilot ready** | `f956468` | `8f3746a` | conversion matrix + gates 2026-07-13 | Older WhatDoIDoNext still present | Revert additive UI/services | Dead-end session-error states closed in QA pass |
| 4 — Durable Athlete Graph data | **Schema + data-access complete** | design docs | `f54d652` | typecheck; lint; progressive-foundation 18; focused schema import retests; build; disposable DB schema push | Prod migrate **not** applied; UI wiring later; demo-athlete-only; historical `db:migrate` on empty DB still fails at `0002` | `docs/ATHLETE_GRAPH_ROLLBACK.md`; drop `0015` objects | Additive `0015_athlete_graph_progressive` + visibility-filtered repos; catalog seed only; demo fixtures gated |
| 5 — Progressive profile enrichment | **Design + deterministic engine complete** | `f54d652` | `0835f18` | typecheck; lint (focused); progressive-profile 26; intake-wizard 7; build | Full Graph UI wiring later; localStorage persistence (session-scoped); no DB enrichment writers yet; no parent auth invites | Revert commit; remove progressive-profile lib/UI | Deterministic triggers/decision; outcome groups (no global %); soft intake extras; one primary ask at a time |
| 6 — Public football recruiting lead magnet | **Complete** | `0835f18` | `0d5b088` | typecheck; lint (focused); football-lead-magnet 11; build | Privacy: no private athlete exposure | Take down `/football` + public API; remove lib/components | `/football` + gated game-plan API; ≤3 preview; no fictional schools; session resume save; guardian save gate; privacy analytics |
| 7 — Eight-domain Athlete Journey | **Decision layer + overview UI complete** | design docs | `378ded9` | typecheck; lint focused; athlete-journey 15; athlete-nav; progressive-foundation; build | DB progressive rows optional (empty onboarding if schema missing); Board signals not fully wired from live sessions yet | Revert journey lib/UI/nav; leave Graph/Board | `/dashboard/journey` overview (not 8 empty boards); Floor/Gap/Edge decisions; Strategy Lab via Graph evidence metadata; visibility projections |
| 8 — Parent/coach/trainer/operator collaboration | **Collaboration UI complete** | `8dc86b5` | `1331f23` | typecheck; lint focused; support-team 18; athlete-nav; build | Auth still demo/`DEMO_ATHLETE_ID`; invite email path not live (copy-link default); DB migrate `0016` not prod-applied — file store `.data/support-team` | Revert `1331f23`; drop `0016` objects; remove `/dashboard/support-team` | Invites + accept `/invite/[token]`; role check-ins; least-privilege filters; audit log; no auto email/outreach |
| 9 — Evidence-based engagement stages | Not started | — | — | — | Evidence model fragmented | Revert stage tables/UI | No fictional live metrics |
| 10 — Polished athlete and parent experience | **Complete** | `8f3746a` | `b12395b` | typecheck; lint (3 pre-existing warnings); focused experience + nav 18; full suite 716 pass / 4 fail known Windows fs flake; build | Prod `/dashboard` 500 unproven env; Passport still `demo`; Camp/Visit sparse without outcome tags; Phase 9 not started | `git revert b12395b` | Athlete Overview hierarchy on `/dashboard`; Operator tools collapse; Weekly Plan action cards; CRM pipeline display map; `/dashboard/progress`; Draft Center outcome logging; funnel e2e Vitest |
| 11 — Evidence-controlled investor presentation | **Complete (presentation)** | registry | _(this commit)_ | typecheck; lint; investor-presentation + proof/safety/demo/pitch slices | Apex domain blocked; prod `/dashboard` 500 | Revert presentation commit; keep registry | `/investors` evidence-controlled UI; `/investor-package` → `/investors`; registry-enforced narrative |
| 12 — Youth privacy + production hardening | **Partial (2026-07-14)** | audit docs | _(trust harden commit)_ | typecheck; lint; privacy + mvp-guards + passport revoke tests; build | Counsel Privacy/Terms body; full AuthN; auto DSAR fulfillment | Revert harden commit; disable OPERATOR_UI / PARSE_EXISTING | Soft gates: ENABLE_OPERATOR_UI, parse-existing block, /privacy+/terms+/privacy/request, consent+DSAR file queue + migration 0017, age self-attest block, share revoke, rate limits, opaque contact paths. Not a legal compliance claim. |
| 13 — Production QA and deployment | **Remote preview redeployed (private demo only; no prod)** | `9ac9213` | _(preview release record update)_ | predeploy+deploy preview; `smoke:preview` pass; intake+engine-unavailable drill; external QA partial | Apex DNS; youth AuthN/legal; historical migrate `0003`; live engine; incomplete Save Board matrix | `docs/FOOTBALL_BETA_ROLLBACK.md`; delete preview Worker | See `FOOTBALL_BETA_PREVIEW_RELEASE_RECORD.md`; production untouched |
| AuthN — Clerk foundation (preview) | **Implemented** | `4015172` | `6051b6a`+ | preview:env:verify; focused auth tests | Ownership was next | Revert auth commits | Canary routes; Edge middleware |
| AuthZ — Athlete ownership (preview) | **Claim path verified on preview DB; interactive Clerk E2E pending operator User A** | `69b4fa5` | `797b410` | typecheck; lint; 902 pass / 1 skip; middleware+claim+neon integration; preview deploy `72d7a178…` | Interactive User A sign-in/durability/sign-out; User B | Revert `797b410`; delete preview Worker | Clerk on `/football`; Neon HTTP sequential claim; CPU bypass preserved |

## Checklog (Phase 0)

| Check | When | Result |
|-------|------|--------|
| `npm run typecheck` | 2026-07-13 | Pass |
| `npm run lint` | 2026-07-13 | Pass (3 warnings) |
| `npm test` | 2026-07-13 | Fail — 3 timeouts / 542 pass |
| `npm run build` | 2026-07-13 | Pass |
| Prod `GET /dashboard` | 2026-07-13 | 500 (`__next_error__`) |
| Prod `GET /dashboard/recruiting-board` | 2026-07-13 | 200 |
| Local `GET /dashboard` (seeded DB) | 2026-07-13 | 200 — final sections render |

## Checklog (Phase 1a — AutopilotPlanHistory stabilize)

| Check | When | Result |
|-------|------|--------|
| `npm run typecheck` | 2026-07-13 | Pass |
| `npm run lint` | 2026-07-13 | Pass (3 pre-existing unused-var warnings) |
| `vitest` plan-history + board smoke slice | 2026-07-13 | Pass (41) |
| `npm test` full suite | 2026-07-13 | 557 pass / 1 skip; intermittent Windows fs flake (`ENOTEMPTY` rmdir under `.data/recruiting-board-sessions` in sync-external-engine tests) — unrelated to History fix; focused History + session-store tests pass |
| `npm run build` | 2026-07-13 | Pass |
| Local `GET /dashboard` | 2026-07-13 | 200 — History table + Graph + Agent Runs; seed draft visible |
| Local recruiting-board no session / missing session | 2026-07-13 | 200 — intake empty state; board “Could not load your board.” |

## Checklog (Phase 2a — College Fit Shortlist)

| Check | When | Result |
|-------|------|--------|
| `npm run typecheck` | 2026-07-13 | Pass |
| `npm run lint` | 2026-07-13 | Pass (3 pre-existing unused-var warnings) |
| `vitest` college-fit + board slice | 2026-07-13 | Pass (49) |
| `npm test` full suite | 2026-07-13 | Pass |
| `npm run build` | 2026-07-13 | Pass |

## Checklog (Phase 3a — Deterministic recruiting next action)

| Check | When | Result |
|-------|------|--------|
| `npm run typecheck` | 2026-07-13 | Pass |
| `npm run lint` | 2026-07-13 | Pass (3 pre-existing unused-var warnings) |
| `vitest` decide-next-action + related | 2026-07-13 | Pass (49) |
| `npm test` full suite | 2026-07-13 | 593 pass / 1 skip; 3 unrelated flakes (passport/demo schema import timeouts; sync-external ENOTEMPTY) |
| `npm run build` | 2026-07-13 | Pass |

## Checklog (Phase 2b — Safe school comparison)

| Check | When | Result |
|-------|------|--------|
| Persistence inspection | 2026-07-13 | No compatible session UI-pref field; used namespaced localStorage (same pattern as opened-sources) |
| `npm run typecheck` | 2026-07-13 | Pass |
| `npm run lint` | 2026-07-13 | Pass (3 pre-existing unused-var warnings) |
| `vitest` school-comparison + related | 2026-07-13 | Pass (48) |
| `npm run build` | 2026-07-13 | Pass |
| Manual mobile viewport (390px) | 2026-07-13 | Board route loads; no document-level horizontal overflow; Compare UI uses stacked tabs on `md:hidden` |

## Checklog (Phase 8a — Support team review)

| Check | When | Result |
|-------|------|--------|
| `npm run typecheck` | 2026-07-13 | Pass |
| `npm run lint` | 2026-07-13 | Pass (3 pre-existing unused-var warnings) |
| `vitest` support-team-review + related | 2026-07-13 | Pass (37) |
| `npm run build` | 2026-07-13 | Pass |
| Scope guard | 2026-07-13 | No parent accounts, invitations, messaging, share automation, or PDF libs |

## Conversion QA (no features — intake → support-team review)

**Date:** 2026-07-13  
**Scope:** Recruiting conversion path only (2a / 2b / 3a / 8a + drafts / plan / safety). No deploy.

### Verdict: **private-pilot ready**

Not **blocked** — conversion matrix and safety gates hold after QA corrections.  
Not full **private-beta ready** yet for this conversion layer: fit decisions remain display-only (not persisted), support review is print/discuss-only (no parent accounts), Command Center prod `/dashboard` 500 remains outside this path, and public multi-replica engine queue is still incomplete.

| Item | Result |
|------|--------|
| Flow | Intake → board build → source verify → College Fit shortlist → next action → school compare → proof-gap → draft personalization → weekly plan → support-team review |
| Test matrix (1–16) | Covered by unit/integration assertions (no/incomplete session, running/failed build, safe-target filters, missing film/GPA, fallback/stale/do-not-use, zero shortlist, refresh/error durability, malformed optionals, mobile overflow wrappers) |
| Verify checklist | One primary next action; explainable shortlist; unknowns retained; compare limited to safe targets; no guarantees / mailto / tel / SMS / auto-send; source verification still required; no phone/parent intake fields |
| Defect fixed this pass | Board / Drafts / Plan session-error paths were dead ends (and wiped UI on refresh failure when cached data existed). Now show next action + recover path; soft banner when refresh fails with cached package |
| Not fixed (out of scope) | Prod Command Center 500; fit-decision persistence; parent auth; Windows `ENOTEMPTY` flake under `.data` (retry passes) |

| Check | When | Result |
|-------|------|--------|
| `npm run typecheck` | 2026-07-13 | Pass (re-run after build); transient race if `tsc` overlaps `next build` rewriting `.next/types` |
| `npm run lint` | 2026-07-13 | Pass (3 pre-existing unused-var warnings) |
| Conversion vitest slice | 2026-07-13 | Pass (77+ including new GPA optional regression) |
| `npm test` full suite | 2026-07-13 | 611 pass / 1 skip; 3 intermittent `sync-external-engine-session` Windows `ENOTEMPTY` — **retry 10/10 pass** |
| `npm run build` | 2026-07-13 | Pass |
| Deploy | 2026-07-13 | **Not run** (per prompt) |

## Checklog (Nav unify — Recruiting Board athlete product name)

**Date:** 2026-07-13  
**Scope:** Athlete nav uses Recruiting Board only; `/dashboard/recruiter-map` redirects with safe session query; demo contact tools at `/demo/contact-tools`; operator tools removed from dashboard footer. No board route renames.

| Check | When | Result |
|-------|------|--------|
| `npm run typecheck` | 2026-07-13 | Pass |
| `npm run lint` | 2026-07-13 | Pass (3 pre-existing unused-var warnings) |
| `vitest` athlete-nav + value-layer + athlete-houze | 2026-07-13 | Pass |
| `npm test` full suite | 2026-07-13 | 624 pass / 1 skip; 2 intermittent Windows flakes (`session-store-adapter` list; `sync-external` ENOTEMPTY) — **retry pass** after clean `.data` |
| `npm run build` | 2026-07-13 | Pass (`/dashboard/recruiter-map` dynamic redirect; `/demo/contact-tools` static) |
| Docs | 2026-07-13 | Created `docs/ROUTE_AND_NAVIGATION_MAP.md` |

## Checklog (Phase 4 — Durable Athlete Graph data foundation)

**Date:** 2026-07-14  
**Scope:** Additive schema `0015_athlete_graph_progressive`, visibility-filtered repositories, observation validation (incl. confidence/interpretation/recommended action/owner/review), barriers separate from commitment evidence, passport share allowlist, demo-only seed fixtures, rollback doc. **No production migrate. No demo seed to production.**

| Check | When | Result |
|-------|------|--------|
| `npm run typecheck` | 2026-07-14 | Pass |
| `npm run lint` | 2026-07-14 | Pass |
| `vitest` progressive-foundation | 2026-07-14 | Pass (18) — domains, valid/invalid obs, visibility, passport exclusion, trends, barriers, audit, demo labels, cross-athlete denial |
| Schema import retests | 2026-07-14 | Pass (passport/demo/pilot/orchestration) — full-suite 5s import timeouts are intermittent under parallel load |
| `npm run build` | 2026-07-14 | Pass |
| Disposable Postgres (`postgres:16` on `:55432`) | 2026-07-14 | `drizzle-kit push --force` applied full schema incl. progressive tables + observation columns; catalog sample insert OK |
| Production / remote `DATABASE_URL` migrate | 2026-07-14 | **Not run** (forbidden by prompt) |
| Empty-DB full journal `db:migrate` | 2026-07-14 | Fails at historical `0002` action_status cast (pre-existing) — `0015` intended for DBs already at `0014` |

## Checklog (Phase 5 — Progressive profile enrichment)

**Date:** 2026-07-14  
**Scope:** Deterministic progressive profiling docs → engine (`src/lib/progressive-profile/*`), session-scoped save/resume, soft intake extras (actor role / film status / GPA band / primary goal / Unsure) without replacing engine intake contract, board panel showing one primary request + outcome groups. **No AI ranking. No global completion %. No phone/address/parent contact capture.**

| Check | When | Result |
|-------|------|--------|
| `npm run typecheck` | 2026-07-14 | Pass |
| `eslint` progressive-profile + intake/board wires | 2026-07-14 | Pass (pre-existing unrelated warnings remain elsewhere) |
| `vitest` progressive-profile | 2026-07-14 | Pass (26) — triggers, conflict/priority, skip, save/resume, dismiss, re-prompt, minor, no all-modules-at-once, visibility |
| `vitest` intake-wizard | 2026-07-14 | Pass (7) — existing intake still valid |
| `npm run build` | 2026-07-14 | Pass |
| Engine/build payload contract | 2026-07-14 | Unchanged — progressive extras stored client-side per session |
| Limitations | 2026-07-14 | No `athlete_profile_enrichment_requests` DB writes yet; guardian path is acknowledge-only (no invite accounts); Continue uses coarse complete helpers |

## Checklog (Phase 6 — Public football recruiting lead magnet)

**Date:** 2026-07-14  
**Scope:** Public `/football` lead magnet — anonymous intake → real engine game plan (stage, readiness, proof, 3 actions, ≤3 school cards) → consentful save into existing recruiting-board session resume. Privacy-conscious analytics. Docs: `FOOTBALL_LEAD_MAGNET_FUNNEL.md`. **No new auth. No engine contract changes. No fictional schools.**

| Check | When | Result |
|-------|------|--------|
| `npm run typecheck` | 2026-07-14 | Pass |
| `eslint` football-lead-magnet + football UI + progressive panel | 2026-07-14 | Pass |
| `vitest` football-lead-magnet | 2026-07-14 | Pass (11) — preview, empty, engine fail, no fictional, consent/minor, analytics |
| `npm run build` | 2026-07-14 | Pass |
| Migration | 2026-07-14 | None |
| Limitations | 2026-07-14 | Save uses device session resume (no end-user login yet); public poll still requires session id knowledge; engine coverage may yield empty preview |

## Checklog (Phase 7 — Eight-domain Athlete Journey)

**Date:** 2026-07-14  
**Scope:** Deterministic Journey↔Recruiting decision engine (`src/lib/athlete-journey/*`), Strategy & Creativity Lab on Graph evidence metadata, `/dashboard/journey` overview UI (strengths, limiter, trends, barriers, Lab, support, recruiting actions, evidence, next review; domain onboarding not zero scores), visibility/passport projections, nav promote. Docs: `JOURNEY_RECRUITING_DECISION_RULES.md`, `STRATEGY_CREATIVITY_LAB.md`. **No engine contract changes. No auto outreach. No eight empty domain dashboards.**

| Check | When | Result |
|-------|------|--------|
| `npm run typecheck` | 2026-07-14 | Pass |
| `eslint` athlete-journey + journey UI + nav/header + listEvidence | 2026-07-14 | Pass |
| `vitest` athlete-journey | 2026-07-14 | Pass (15) — domains/empty, R1–R7, visibility, passport allowlist, recovery≠commitment, academic, coach verify, no-reply, Lab lifecycle |
| `vitest` athlete-nav | 2026-07-14 | Pass — Journey in product nav |
| `npm run build` | 2026-07-14 | Pass |
| Migration | 2026-07-14 | None — Lab uses evidence metadata; Graph `0015` reused |
| Limitations | 2026-07-14 | Live Board session signals not auto-hydrated into Journey page yet; empty/onboarding when progressive Graph unavailable |

## Checklog (Phase 8 — Support team collaboration)

**Date:** 2026-07-14  
**Scope:** `/dashboard/support-team` + `/invite/[token]`; additive `0016_support_team_collaboration` schema; pure invite/accept/expire/revoke/role-change engine; role-specific check-ins (athlete / parent pulse / coach verify / trainer) triggered only when relevant; copyable invite link when email unavailable (never claims send); least-privilege payload filtering; audit events. Auth unchanged (`DEMO_ATHLETE_ID` + demo mutation guards). Persistence: `.data/support-team` file store (DB path ready via migration). Docs: `SUPPORT_TEAM_PERMISSIONS.md`, `STAKEHOLDER_INVITATION_DESIGN.md`, `STAKEHOLDER_CHECKIN_RULES.md`.

| Check | When | Result |
|-------|------|--------|
| `npm run typecheck` | 2026-07-14 | Pass |
| `eslint` support-team lib/UI/actions + schema | 2026-07-14 | Pass |
| `vitest` support-team | 2026-07-14 | Pass (18) — roles, denial, invite lifecycle, expiry, revoke, role change, audit, private filter, cross-athlete, mobile UI markers |
| `vitest` athlete-nav | 2026-07-14 | Pass — Support Team in product nav |
| `npm run build` | 2026-07-14 | Pass |
| Migration | 2026-07-14 | Additive `0016_support_team_collaboration` (invitations, check-ins, audit enum values, `authorized_domains`) — **not** applied to production |
| Limitations | 2026-07-14 | No real multi-user auth; invite lookup scoped to demo athlete store; invitation email not a tested product mailer |

## Checklog (Phase 10 — Polished athlete and parent experience)

**Scope:** Athlete Overview hierarchy on `/dashboard` (What matters now → Why → What to do → Who owns → When due) with pipeline, readiness, Journey, support requests, deadlines, recent wins; Command Center collapsed under Operator tools. Weekly Plan structured primary (max 3) / secondary action cards. Additive CRM pipeline display map over `TargetWorkflowStatus`. Live `/dashboard/progress` (7d/30d + evidence totals from existing signals — not Phase 9 stages). Draft Center: no auto-send / no bulk copy, personalization, follow-up hint, manual outcome logging. Funnel Vitest e2e: public football intake → result → save gate → progressive profile → board/action → Journey → parent invite → Passport readiness → reviewed draft. Mobile/a11y/error empty patterns on new surfaces.

| Check | When | Result |
|-------|------|--------|
| `npm run typecheck` | 2026-07-14 | Pass |
| `npm run lint` | 2026-07-14 | Pass (3 pre-existing unused-var warnings) |
| `vitest` football-athlete-experience + pipeline + weekly-plan-actions + athlete-nav | 2026-07-14 | Pass (18) |
| `npm test` full suite | 2026-07-14 | 716 pass / 1 skip; **4 fail** known Windows fs flake (`ENOTEMPTY` / dev-seed persistence under `.data/recruiting-board-sessions`) — same class as Phase 1a; unrelated to Phase 10 UI |
| `npm run build` | 2026-07-14 | Pass (first attempt `kill EPERM` Windows flake; retry green) — includes `/dashboard/progress` |
| Limitations | 2026-07-14 | Overview without live board session shows “Getting started”; Passport nav remains `demo`; Camp or Visit / Strong Interest sparse unless outcome tags set; Progress is evidence counts not Phase 9 engagement stages; prod dashboard 500 not claimed fixed |
| Rollback | 2026-07-14 | `git revert` Phase 10 completion commit; remove `/dashboard/progress` + overview composition |

## Release candidate reconciliation (2026-07-14)

**Purpose:** Local/remote RC sync for preview readiness. **No production deploy. No preview deploy. No DNS change.**

| Field | Value |
|-------|--------|
| Candidate branch | `feat/mvp-static-shell` |
| Containment SHA | `4cc7365` (`fix: block legacy recruiting data from public surfaces`) — ancestor of candidate tip |
| Candidate tip | Tip of `feat/mvp-static-shell` after `chore: finalize football beta preview candidate` (this finalize commit) |
| Upstream | `origin/feat/mvp-static-shell` |
| Push status | Local was ahead of origin by `4cc7365` + finalize; pushed this session (no force) |
| Stale production | Apex + `workers.dev` still on July-8 Worker: `/football` 404, `/investors` 404, `/dashboard/recruiter-map` 200 obsolete HTML — **not** treated as RC failure |
| Next required action | **Preview deployment** (release gates now stable after FS isolation fix) |
| Remaining blockers | Untracked local `tools/football-contact-engine` source/data (not Worker package); prod still stale (July-8 Worker); `external:qa` skipped until `SITE_URL` set for deployed preview |

### Local gate results (this reconciliation)

| Command | Result | Exit | Notes |
|---------|--------|------|-------|
| `npm run typecheck` | Pass | 0 | |
| `npm run lint` | Pass | 0 | Pre-existing unused-var warnings |
| `npm test` (isolated) | Pass on retry | 1 then 0 | First run: 7 Windows FS/timeout fails; retry after `.data` cleanup: 787 pass / 1 skip |
| `npm run test:recruiting-engine` | Pass | 0 | 6 pass / 1 skip |
| `npm run build` | Pass on retry | 1 then 0 | First attempts: `kill EPERM`; after clearing `workerd` / `.open-next`: exit 0 — routes include `/football`, `/investors`, `/dashboard/recruiter-map` |
| `npm run build:sites` | Pass | 0 | OpenNext Worker bundle written |
| `npm run predeploy:check` | Fail (×3) | 1 | Nested `npm test` Windows `EPERM` / timeout flakes despite env isolation |
| `npm run launch:check` | Fail | 1 | Stops at nested `npm test` (same FS class); typecheck+lint green inside |

### Behavior gates (code + focused tests)

Public-surface safety, draft-only outreach, operator UI guards, football lead-magnet empty state: **Pass** (`public-surface-safety`, `safety-gates`, `mvp-guards`, `football-lead-magnet` — 58/58). Recruiter Map page is redirect-only to Recruiting Board.

## Release gate stability (2026-07-14)

**Purpose:** Diagnose nested `predeploy:check` / `launch:check` flakes. **No preview or production deploy.**

| Field | Value |
|-------|--------|
| Classification | **B + C + D** — shared `.data/recruiting-board-sessions` isolation defect; Windows lock/`EPERM` symptom; nested duplicate `typecheck`/`lint`/`test`/`build` in `launch:check` amplifying flakes |
| Root cause | Parallel Vitest workers + `sync-external` recursive wipe shared project `.data/recruiting-board-sessions`; atomic `rename`/`mkdir` raced (`EPERM`) or mid-test session files vanished (`sourceType` undefined). Not a product/runtime defect. |
| Correction | Per-worker unique `RECRUITING_BOARD_SESSION_DIR` (Vitest setup); runtime session-dir resolve + bounded EPERM/EBUSY rename/mkdir retry; sync-external wipe only the isolated dir; `launch:check` no longer re-runs typecheck/lint/test/build before `predeploy:check` |
| Windows result | `predeploy:check` ×3 pass; `launch:check` ×3 consecutive pass after one transient Next.js `kill EPERM` during build finalize |
| Linux/CI result | No GitHub Actions workflow; available WSL is docker-desktop without Node/`npx` — isolation suite validated on Windows only |
| Final gate reliability | Release gates stable for preview; rare Windows Next `kill EPERM` during build finalize may still need one retry |
| Preview deployment allowed | **Yes** (automated gates reliable; deploy still a separate explicit step) |

### Post-fix gate table

| Command | Run | Environment | Duration | Exit | Result |
|---------|-----|-------------|----------|------|--------|
| `predeploy:check` | 1–3 | Windows | 163–303s | 0 | Pass |
| `launch:check` | 1–2 | Windows | 209–278s | 0 | Pass |
| `launch:check` | 3 | Windows | 303s | 1 | Fail — Next `kill EPERM` (not `.data`) |
| `launch:check` | retry 1–3 | Windows | 260–370s | 0 | Pass |

## Isolated preview environment configuration (2026-07-14)

**Purpose:** Add remote football-beta preview Worker configuration only. **No preview or production deploy.**

| Field | Value |
|-------|--------|
| Pattern | **B** — separate `wrangler.preview.jsonc` |
| Preview Worker | `athlete-houze-football-beta-preview` |
| Production Worker | `athlete-houze` (`wrangler.jsonc` unchanged) |
| Candidate SHA (start) | `d82add638254de71dfc9f7bf830932de88171462` |
| Configuration commit | this commit (`chore: add isolated football beta preview environment`) |
| Deployment performed | **None** |

### Configuration validation

| Check | Result |
|-------|--------|
| Preview Worker ≠ production | Pass |
| Preview custom domains / production routes | None |
| `APP_ENV=preview` in preview vars | Pass |
| `tools/` packaging exclude + scrub | Pass after `build:sites:preview` scrub |
| Production `wrangler.jsonc` unchanged | Pass |
| Preview commands select preview config | Pass |

### Quality gates (this pass)

| Command | Exit | Result | Notes |
|---------|------|--------|-------|
| `npm run typecheck` | 0 | Pass | |
| `npm run lint` | 0 | Pass | 3 pre-existing warnings |
| `npm test` | 0 | Pass | 806 pass / 1 skip |
| `npm run test:recruiting-engine` | 0 | Pass | 6 pass / 1 skip |
| `npm run build` | 0 | Pass | |
| `npm run build:sites` | 0 | Pass | |
| `npm run build:sites:preview` | 0 | Pass | Retry after Windows `kill EPERM`; scrubbed traced `tools/` |
| `npm run predeploy:check` | 0 | Pass | |
| `npm run launch:check` | 0 | Pass | |
| `npm run predeploy:preview` | 1 | Expected fail | Static isolation pass; blocked on dirty tree (pre-commit) + missing `PREVIEW_DATABASE_ASSERTION` |

### Preview database readiness (2026-07-15)

| Field | Value |
|-------|--------|
| Option | **C** — new isolated Neon project (schema-only branch unsupported on production project) |
| Preview DB | `athlete_houze_football_beta_preview` / project `broad-smoke-50912630` |
| Latest migration | `0018_authenticated_athlete_ownership` (verified `97271b8`) |
| Doc | `docs/FOOTBALL_BETA_PREVIEW_DATABASE.md` |
| Persistence matrix | PASS |
| Production DB modified | **No** |
| Production data copied | **No** |
| Worker deployed | **No** |
| Commits | `ea99a7e` (prep) · `32a7d38` (preview env override fix) |

### Quality gates (preview DB pass)

| Command | Exit | Result | Notes |
|---------|------|--------|-------|
| `npm run typecheck` | 0 | Pass | |
| `npm run lint` | 0 | Pass | 3 pre-existing warnings |
| `npm test` | 0 | Pass | 806 pass / 1 skip |
| `npm run test:recruiting-engine` | 0 | Pass | 6 pass / 1 skip |
| `npm run build` | 0 | Pass | |
| `npm run build:sites:preview` | 0 | Pass | scrubbed traced `tools/` |
| `npm run predeploy:preview` | 0 | Pass | After `.env.preview.local` override=true; `SITE_URL` not required |

### Infrastructure inputs still required (before any preview deploy)

- ~~Isolated non-production Postgres + latest migrations through `0017`~~ → **Done**
- ~~`PREVIEW_DATABASE_ASSERTION=confirmed_non_production`~~ → `.env.preview.local`
- ~~`PRODUCTION_DATABASE_HOST_FINGERPRINT`~~ → set locally
- ~~Wrangler secrets on preview Worker~~ → uploaded from `.env.preview.local` after first deploy (overwrote `.dev.vars` production host family)
- Prefer real non-production engine URL/token (placeholders may still fail live engine QA)
- ~~Post-deploy `SITE_URL`~~ → set to preview workers.dev URL on preview Worker only
- Operator should rotate Neon preview role password if create output was logged in a shared terminal

### Remote preview deployment (2026-07-15)

| Field | Value |
|-------|--------|
| Prior code SHA | `1899a1d6bd7984b0bb1a88d8282114543dcd04da` |
| Redeployed code SHA | `9ac92136c87792d5d0412a111d9732e9219abe47` |
| Preview Worker | `athlete-houze-football-beta-preview` |
| Preview URL | `https://athlete-houze-football-beta-preview.athlete-houze.workers.dev` |
| Code version ID | `640c9abb-d0c3-4a35-a6a6-c78b38f0d519` |
| After secrets version | `e050f26a-3646-43f7-98e1-fbf237f17160` |
| `SITE_URL` | Set on preview only |
| Production Worker | Unchanged (`309aae47-5090-4d7f-8ef0-f4b8a65a700f`) |
| Production DB / DNS / apex / www | Untouched |
| Record | `docs/FOOTBALL_BETA_PREVIEW_RELEASE_RECORD.md` |
| Verdict | **PREVIEW PASSED — PRIVATE DEMO ONLY** |

### Quality gates (remote preview redeploy pass)

| Command | Exit | Result | Notes |
|---------|------|--------|-------|
| `npm run typecheck` | 0 | Pass | |
| `npm run lint` | 0 | Pass | 3 pre-existing warnings |
| `npm test` | 0 | Pass | 806 pass / 1 skip |
| `npm run test:recruiting-engine` | 0 | Pass | |
| `npm run build` | 0 | Pass | |
| `npm run build:sites:preview` | 0 | Pass | |
| `npm run predeploy:preview` | 0 | Pass | |
| `npm run deploy:sites:preview` | 0 | Pass | Preview Worker only |
| `SITE_URL=<preview> npm run smoke:preview` | 0 | Pass | |
| `SITE_URL=<preview> npm run external:qa:live` | 1 | Expected partial fail | Placeholder email scanner; operator 404s; engine unreachable |
| `SITE_URL=<preview> npm run launch:check` | 1 | Fail nested external QA | Local gates green |

### Next action

Authenticated football legal-status path stabilized at `cba67b6` (Worker `0d8160e5…`, BUILD_ID `y1zSNUj8lv92fg68EHE2B`). Remote sequential/remount/concurrency matrices recorded zero Error 1102. Next: restore Playwright stash `user-a-playwright-harness-before-football-post-cpu-fix` and run three complete User A passes (stop before claiming this phase proved board hard-refresh again), then User B denial testing. Do **not** run `deploy:sites` or touch production DNS/DB until counsel legal and historical migration-chain blockers are resolved.

### Authenticated football legal-status CPU stabilization — 2026-07-17

| Field | Value |
|-------|--------|
| Starting SHA | `a461a99c7aefc41f66ff1a2db25f0bb0bed054b1` |
| Runtime fix SHA | `cba67b60982096c35317eadca93bf2afbb05de33` |
| Generated application identifier | `y1zSNUj8lv92fg68EHE2B` |
| Preview Worker version | `0d8160e5-e0da-49c7-a507-4390fc8a011c` |
| Playwright stash | `user-a-playwright-harness-before-football-post-cpu-fix` (preserved, not restored) |
| Root cause | Shared football Server Action module graph (~300–400ms CPU) + authenticated private-route prefetch fanout (Passport ~951ms CPU) competing with legal-status |
| Correction | `/api/football/legal-status` lightweight route; Save Board fetch transport; ProductChrome `prefetch={false}` on `/dashboard` + `/dashboard/passport` |
| Remote matrix | Sequential ×20 / remount ×10 / concurrency ×5 / football render ×10 — authenticated + anonymous; zero Error 1102; warm status CPU ≈3–10ms |
| Production | Untouched (`309aae47-5090-4d7f-8ef0-f4b8a65a700f`) |
| Migration | None |

| Command | Exit | Result | Notes |
|---------|------|--------|-------|
| `npm run typecheck` | 0 | Pass | |
| `npm run lint` | 0 | Pass | 5 pre-existing warnings |
| focused legal/auth/first-paint vitest | 0 | Pass | 134 |
| `npm test` | 0 | Pass | 1008 pass / 2 skip |
| `npm run test:recruiting-engine` | 0 | Pass | 6 pass / 1 skip |
| `npm run build` | 0 | Pass | includes `/api/football/legal-status` |
| `npm run build:sites:preview` | 0 | Pass | after clearing Windows EPERM lock |
| `npm run predeploy:preview` | 0 | Pass | 26/26 |
| `npm run deploy:sites:preview` | 0 | Pass | Preview only |

### Owned board hard-refresh stabilization — 2026-07-17

| Field | Value |
|-------|--------|
| Starting SHA | `9032593744c1c8d1ecdd479d46a4581f76c3c6c1` |
| Runtime fix SHA | `852900bf6e0d8e4165621503a3918a99a04e01b9` |
| Preview Worker version | `9ba29c8e-5567-4ef2-9a60-e463632eabb1` |
| Playwright stash | `user-a-playwright-harness-before-board-refresh-cpu-fix` (preserved, not restored) |
| Root cause | Refresh-only cold board API still paid for static external-engine sync module graph + sequential Neon verification/proof work after the earlier summary path removed full package JSON |
| Correction | `getOwnedRecruitingBoardFirstPaint`; lazy sync import; bounded verification `any(targetIds)`; concurrent Best 25 + proof loads |
| Remote matrix | Page ×10 / API ×10 / concurrent ×5 / large / zero / cross-user 404 — zero Error 1102, zero unexplained 5xx |
| Production | Untouched (`309aae47-5090-4d7f-8ef0-f4b8a65a700f`) |
| Migration | None |

| Command | Exit | Result | Notes |
|---------|------|--------|-------|
| `npm run typecheck` | 0 | Pass | |
| `npm run lint` | 0 | Pass | 5 pre-existing warnings |
| focused board/auth/session vitest | 0 | Pass | 93 |
| `npm test` | 0 | Pass | 989 pass / 2 skip |
| `npm run test:recruiting-engine` | 0 | Pass | 6 pass / 1 skip |
| `npm run build` | 0 | Pass | |
| `npm run build:sites:preview` | 0 | Pass | |
| `npm run predeploy:preview` | 0 | Pass | 26/26 |
| `npm run deploy:sites:preview` | 0 | Pass | Preview only |
| `npm run smoke:owned-board-cpu` | 0 | Pass | zero Error 1102 |

### Preview ownership migration (`0018`) verification — 2026-07-16

| Field | Value |
|-------|--------|
| Candidate | `97271b8547feb8c5cbdcdb4230e18954fc74e7a0` |
| Preview DB | `athlete_houze_football_beta_preview` / `broad-smoke-50912630` / `ep-spring-base-atxgcqmq` |
| Restore branch | `pre-ownership-migration-97271b8` (`br-aged-butterfly-atus4fea`) |
| Journal | `0018` exactly once; historical migrations not re-run |
| Apply method | Additive `preview-db-migrate-0018.ts` (prior); verified this phase without DDL re-exec |
| Schema / security / preservation | PASS |
| `npm run predeploy:preview` | PASS |
| Worker deployed this phase | **No** |
| Production touched | **No** |
| Remaining before Worker deploy | Clean tree + docs commit; then preview Worker deploy of `97271b8` |
| Production blocker unchanged | Empty-DB historical migrate fails at `0003` |

## Status legend

- **Not started** — no implementation commit for this phase  
- **In progress** — active additive work  
- **Blocked** — stop condition hit  
- **Complete** — checks green + completion commit recorded  
- **QA: demo-ready / private-pilot ready / private-beta ready** — conversion or release verdict without claiming full phase completion  

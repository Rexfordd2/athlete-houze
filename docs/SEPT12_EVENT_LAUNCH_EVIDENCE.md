# September 12, 2026 event launch evidence

Verification time (UTC): `2026-09-10T02:09:57Z`

Classification: **VERIFIED** = directly inspected in this run. **REPORTED** = present in a log or PR description, not independently rerun here. **UNVERIFIED** = not measured, or blocked on operator/platform permission.

This document does not claim that software tests proved confidence, motivation, training improvement, or longer careers.

## Release identity

| Item | Value | Classification |
| --- | --- | --- |
| Integration candidate SHA (app) | `f68801d5e40da527fbd9ab1262db9d6078a30627` | VERIFIED |
| Candidate branch | `cursor/sept12-event-release-0d51` | VERIFIED |
| Integration PR | https://github.com/Rexfordd2/athlete-houze/pull/12 merged to `main` | VERIFIED |
| Final `main` / live release SHA | `cec9d1e3c883fc391371332398ff80a8249c5433` | VERIFIED |
| Previous live production SHA | `ba4ab5d577c1a2dd5c50187ad0b8acc930dbe46e` | VERIFIED (superseded) |
| PR #10 head (preview stack) | `7046a7dfe36d0d978400599afd158ecae8082793` | VERIFIED |
| PR #9 | draft/open at inspection; **not** merged as an intermediate `main` release | VERIFIED |
| PR #11 | NODE_ENV patch byte-identical to `7182cea` already in #10; not merged | VERIFIED |
| Historical CI run `34389287155` | Passed 2,095 tests on PR merge ref `b0248aecc`; not this candidate | REPORTED (prior assessment); not reused as proof |
| Candidate Verify CI | https://github.com/Rexfordd2/athlete-houze/actions/runs/34427037669 success on `f68801d` | VERIFIED |
| GitHub production workflow after merge | https://github.com/Rexfordd2/athlete-houze/actions/runs/34427915213 **failed** (`Missing production secret: CLOUDFLARE_ACCOUNT_ID`) | VERIFIED |
| Live production origin | https://athletehouze.com and https://www.athletehouze.com | VERIFIED |
| Isolated preview origin | https://athlete-houze-football-beta-preview.athlete-houze.workers.dev / `beta.athletehouze.com` | VERIFIED |

#9 was not merged to `main` as an intermediate release. Production was deployed from this agent with Wrangler because GitHub Environment `production` lacked Cloudflare and Clerk values. Live SHA still matches merge commit `cec9d1e`.

## Checks and skips

| Check | Result | Classification |
| --- | --- | --- |
| `npm run typecheck` | pass on candidate | VERIFIED |
| `npm run lint` | 0 errors; 9 pre-existing unused-var warnings outside this change | VERIFIED |
| `npm test` | 2111 passed, 1 skipped (recruiting-engine job-failure path) | VERIFIED |
| `npm run build` (via preview OpenNext) | pass; Next.js 16.2.9 middleware→proxy deprecation notice only | VERIFIED |
| `npm run build:sites` | pass on Verify CI `34427037669` and again on `cec9d1e` for the production package | VERIFIED |
| `npm run build:sites:preview` | pass; baked `releaseSha=f68801d…` | VERIFIED |
| `npm run preview:env:status` | local `.env.preview.local` missing; named keys present in agent process env | VERIFIED |
| `npm run preview:env:verify` | pass after applying documented public Clerk path defaults (`/sign-in`, `/sign-up`, `/dashboard/setup`) | VERIFIED |
| `npm run predeploy:preview` | 29 pass / 0 fail; preview DB host ≠ production fingerprint | VERIFIED |
| Preview deploy | Worker `athlete-houze-football-beta-preview` version `4fdddddf-e5a9-478c-90cb-dc7ce00b9fb4`; custom domain `beta.athletehouze.com` | VERIFIED |
| `npm run smoke:preview` | pass; healthz `appMode=preview`, `dbReachable`, SHA `f68801d…` | VERIFIED |
| `AH_AUTHENTICATED_ACCEPTANCE=required` retained-tools E2E | 8/8 passed against preview | VERIFIED |
| Production HTML with a non-browser User-Agent | 403 | VERIFIED; does not prove athletes receive 403 |
| Production HTML with a browser User-Agent | `/` `/opportunity-scan` `/proof-sprint` `/sign-in` HTTP 200; unauthenticated `/dashboard` 307 to `/sign-in` | VERIFIED |
| Production homepage CTA | gold button is Opportunity Scan (“Start free 3–5 min scan”); “Begin Proof Sprint” gold CTA absent | VERIFIED |
| Cursor dashboard entries `PREVIEW_DATABASE_ASSERTION` / `PRODUCTION_DATABASE_HOST_FINGERPRINT` | dashboard JSON owner-restricted; not independently edited | UNVERIFIED (dashboard). Effective process env in this run: assertion `confirmed_non_production`, fingerprint = repo production pooler host, `DATABASE_URL` host ≠ that fingerprint | VERIFIED (process env) |
| GitHub Actions secret timestamps / production vars list | HTTP 403 | UNVERIFIED (list). Workflow log shows those three values empty in Environment `production` | VERIFIED (empty at deploy time) |
| Cloudflare token rotation vs previously exposed token | current token authenticates (`wrangler whoami` and production deploy); rotation/revocation of the old credential not proven | UNVERIFIED |
| `npm run test:a11y` | not run this pass | SKIPPED — retained-tools E2E included a 320px keyboard drawer check |
| Production authenticated signup / FitMap / task completion | not executed (agent Clerk keys are `pk_test_` / `sk_test_`; production bundle is `pk_live_`; preview fixtures were not pointed at production) | UNVERIFIED |
| Founder three-family athlete pilot | not run | UNVERIFIED |

## Production Worker / routing

| Item | Value | Classification |
| --- | --- | --- |
| Production Worker name | `athlete-houze` | VERIFIED |
| Current 100% version | `32449c2c-f9a9-4e2e-81d7-d4ec33af151a` tagged `git-cec9d1e3c883fc391371332398ff80a8249c5433` | VERIFIED |
| Deployment created | `2026-09-10T02:06:48.068381Z` | VERIFIED |
| Live `/api/healthz.releaseSha` (apex and www) | `cec9d1e3c883fc391371332398ff80a8249c5433` | VERIFIED |
| `ok` / `appMode` | `true` / `production` | VERIFIED |
| HTTP status | 200 (liveness contract preserved) | VERIFIED |
| `dbReachable` | `true` | VERIFIED |
| `legalConfiguration.ready` / `privateOnboardingAllowed` | `true` / `true` | VERIFIED |
| `authenticatedWorkflowReady` | `true` | VERIFIED |
| `launchReady` / `launchBlockers` | `true` / `[]` | VERIFIED |
| Production Clerk publishable key in live JS | `pk_live_` prefix, length 39; `pk_test_` absent | VERIFIED (prefix/length only) |
| Opportunity Scan contract | page contains “Athlete Opportunity Scan”; gold CTA “Start the free scan” | VERIFIED |
| Proof Sprint | `data-proof-sprint-checkout="manual"`; Stripe checkout URL absent | VERIFIED |
| `PROOF_SPRINT_CHECKOUT_URL` in `wrangler.jsonc` | empty string | VERIFIED |
| Connected Sites August listing | not used as routing authority | VERIFIED (ignored) |
| Live Stripe | empty/manual; `PROOF_SPRINT_CHECKOUT_URL` empty in Worker vars | VERIFIED |
| Worker secret **names** (values not inspected) | includes `DATABASE_URL`, `CLERK_SECRET_KEY`, `AUTHENTICATED_WORKFLOW_READY`, legal document hashes, recruiting engine settings | VERIFIED |
| Deploy path | Wrangler from this agent on `cec9d1e`; `DATABASE_URL` unset during upload; `keep_vars: true` | VERIFIED |

Rollback (do not destroy data): restore Worker version `a9aa4411-833d-467b-8cb2-d76cfed6e571` (`releaseSha:ba4ab5d577c1a2dd5c50187ad0b8acc930dbe46e`) with Wrangler rollback / versions. Do not reset the database.

GitHub production workflow remains the intended future deploy path. It cannot succeed until Environment `production` has `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, and production `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (`pk_live_`, not preview `pk_test_`).

## Migrations

| Item | Value | Classification |
| --- | --- | --- |
| Repo journal head | `0032_authenticated_athlete_link_backfill` (33 entries) | VERIFIED |
| New migration in this candidate | none | VERIFIED |
| Preview drizzle ledger row count | 33 | VERIFIED |
| Production migration ledger dump | no production `DATABASE_URL` in this agent (injected URL is not the production fingerprint) | UNVERIFIED |
| Applied this run | none | VERIFIED |
| Inference | live production reports `dbReachable: true` and `launchReady: true` on SHA `cec9d1e`, which includes 0032 | Logical inference, not a ledger dump |

No import rerun, schema push, or data reset was performed.

## Code changes (this candidate, vs PR #10)

Changed areas:

- Autopilot regeneration no longer deletes completed/submitted/reviewed actions.
- Completions claim the row before domain inserts (Neon HTTP cannot use interactive transactions).
- FitMap completion does not insert sent coach outreach.
- Recruiting completion stores `status: "draft"` and `sentAt: null`.
- Training/recovery duration and content URL are recorded only from validated athlete input.
- Unreviewed training is a planning step, not a workout to perform.
- Agent stubs no longer assume WR/slot workouts, invented scores, alumni credits, or unearned weekly progress.
- Production workflow restores `steps:` and refuses non-`main` dispatch; post-deploy requires `launchReady`.
- Homepage keeps Opportunity Scan as the primary public CTA. Live production now matches this SHA.

## Runtime configuration (names/status only)

| Setting | This agent | Classification |
| --- | --- | --- |
| Clerk publishable key (agent env) | `pk_test_` | VERIFIED — correct for preview; not copied into the production package |
| Clerk secret key (agent env) | `sk_test_` | VERIFIED — preview/testing |
| Production Clerk publishable key (live JS) | `pk_live_` | VERIFIED |
| Production Clerk secret | present as Worker secret name `CLERK_SECRET_KEY`; value not read | VERIFIED (name only) |
| Preview `DATABASE_URL` | Neon host, not equal to production fingerprint | VERIFIED |
| `PREVIEW_DATABASE_ASSERTION` | `confirmed_non_production` | VERIFIED |
| `PRODUCTION_DATABASE_HOST_FINGERPRINT` | matches repo production pooler host; not preview-like | VERIFIED (this process) |
| `--from-env` saver | not used | VERIFIED |
| Live Stripe | empty/manual | VERIFIED |

Operator still needed for Cursor dashboard: convert `PREVIEW_DATABASE_ASSERTION` and `PRODUCTION_DATABASE_HOST_FINGERPRINT` to ordinary Environment Variables with no duplicate Runtime Secret definitions, then confirm effective runtime values. This run’s injected values already matched the required meanings.

## Production acceptance (required for athlete use)

| Flow | Result | Classification |
| --- | --- | --- |
| Public homepage / Opportunity Scan / Proof Sprint | load with browser UA; Scan is the gold event entry; Proof Sprint is complimentary/manual | VERIFIED (public) |
| Sign-in page | HTTP 200 | VERIFIED (public shell only) |
| Sign-up, consent, guardian handoff | not executed on production | UNVERIFIED |
| Initial save / refresh / sign-out / sign-in / return | preview retained-tools 8/8; not production | VERIFIED (preview) / UNVERIFIED (production) |
| Dashboard next step + Autopilot persistence | preview Autopilot spec passed (same action ID, Home/Autopilot agree, athlete cannot self-approve) | VERIFIED (preview) |
| FitMap save/reopen | included in preview Home→Board→FitMap spec | VERIFIED (preview) |
| Parent/coach access | preview invitation specs passed | VERIFIED (preview) |
| Cross-account isolation | preview coach/parent specs; no production adversarial pass | VERIFIED (preview) / UNVERIFIED (production) |
| Clean-phone / cellular / event Wi-Fi | not performed | UNVERIFIED |
| Founder three-family pilot (non-WR + little/no film) | not performed | UNVERIFIED |

Live origin technical checks for this SHA passed. Authenticated production walks and the founder athlete pilot remain founder-owned. READY FOR EVENT still requires that pilot.

## Residual risks

- Concurrent Neon HTTP completion: the row is claimed first; a crash after claim and before domain insert can leave a completed action with missing evidence rather than a duplicate. Missing stays missing.
- Unreviewed training copy is completable as a planning step (`humanReviewRequired: false` on that action). Drill lists that still need review are not presented as a workout.
- Preview `launchReady` is `false` because `authenticatedWorkflowReady` is false on the preview Worker. Production `launchReady` is `true`.
- Historical FitMap completions that may have written `coach_outreach` as sent were not inspected (no production PII-safe ledger access). Do not fabricate a repair.
- GitHub `production` environment still cannot deploy; a later push to `main` will fail the workflow until those secrets/vars are filled. The live Worker will stay on `cec9d1e` unless Wrangler is used again.

## Next owner actions

1. Fill GitHub Environment `production` with `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, and production `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (`pk_live_`). Do not put preview test keys in production.
2. Confirm Cloudflare token rotation/revocation in the Cloudflare dashboard (current token works; old-token status unknown).
3. Convert the two Cursor dashboard entries named above if they still disagree with this run’s process env.
4. Run designated synthetic QA on https://athletehouze.com (not preview fixtures). Then run the Friday three-family pilot on production with a non-WR athlete and a little/no-film athlete. Do not coach scores upward.
5. Before Saturday, test the real QR/link on a phone over cellular, sign out on any shared device, and confirm support access.

## Release status

**READY FOR ATHLETE PILOT**

Production origin https://athletehouze.com serves merge SHA `cec9d1e3c883fc391371332398ff80a8249c5433` (Worker `32449c2c-f9a9-4e2e-81d7-d4ec33af151a`) with `launchReady: true`, database reachable, legal/private onboarding allowed, authenticated-workflow flag true, Opportunity Scan as the public entry, and live Stripe empty. Preview authenticated acceptance for the candidate was 8/8. Authenticated production signup/return/completion and the founder three-family pilot are UNVERIFIED, so this is **not** READY FOR EVENT. Software tests did not measure athlete confidence or motivation.

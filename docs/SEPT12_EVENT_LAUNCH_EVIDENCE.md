# September 12, 2026 event launch evidence

Verification time (UTC): `2026-09-10T02:01:50Z`

Classification: **VERIFIED** = directly inspected in this run. **REPORTED** = present in a log or PR description, not independently rerun here. **UNVERIFIED** = not measured, or blocked on operator/platform permission.

This document does not claim that software tests proved confidence, motivation, training improvement, or longer careers.

## Release identity

| Item | Value | Classification |
| --- | --- | --- |
| Integration candidate SHA | `f68801d5e40da527fbd9ab1262db9d6078a30627` | VERIFIED |
| Candidate branch | `cursor/sept12-event-release-0d51` | VERIFIED |
| Candidate PR | https://github.com/Rexfordd2/athlete-houze/pull/12 | VERIFIED |
| Current `main` SHA (pre-merge) | `ba4ab5d577c1a2dd5c50187ad0b8acc930dbe46e` | VERIFIED |
| PR #10 head (preview stack) | `7046a7dfe36d0d978400599afd158ecae8082793` | VERIFIED |
| PR #9 target | `cursor/football-beta-direct-tools-fb04` → `main`, draft/open at inspection | VERIFIED |
| PR #11 | NODE_ENV patch byte-identical to `7182cea` already in #10; not merged | VERIFIED |
| Historical CI run `34389287155` | Passed 2,095 tests on PR merge ref `b0248aecc`; not this candidate | REPORTED (prior assessment); not reused as proof |
| This candidate Verify CI | https://github.com/Rexfordd2/athlete-houze/actions/runs/34427037669 success on `f68801d` | VERIFIED |
| Live production origin | https://athletehouze.com | VERIFIED |
| Isolated preview origin | https://athlete-houze-football-beta-preview.athlete-houze.workers.dev | VERIFIED |

#9 was not merged to `main` as an intermediate release.

## Checks and skips

| Check | Result | Classification |
| --- | --- | --- |
| `npm run typecheck` | pass | VERIFIED |
| `npm run lint` | 0 errors; 9 pre-existing unused-var warnings outside this change | VERIFIED |
| `npm test` | 2111 passed, 1 skipped (recruiting-engine job-failure path) | VERIFIED |
| `npm run build` (via preview OpenNext) | pass; Next.js 16.2.9 middleware→proxy deprecation notice only | VERIFIED |
| `npm run build:sites` | pass on GitHub Verify `34427037669` | VERIFIED |
| `npm run build:sites:preview` | pass; baked `releaseSha=f68801d…` | VERIFIED |
| `npm run preview:env:status` | local `.env.preview.local` missing; named keys present in agent process env | VERIFIED |
| `npm run preview:env:verify` | pass after applying documented public Clerk path defaults (`/sign-in`, `/sign-up`, `/dashboard/setup`) | VERIFIED |
| `npm run predeploy:preview` | 29 pass / 0 fail; preview DB host ≠ production fingerprint | VERIFIED |
| Preview deploy | Worker `athlete-houze-football-beta-preview` version `4fdddddf-e5a9-478c-90cb-dc7ce00b9fb4`; custom domain `beta.athletehouze.com` | VERIFIED |
| `npm run smoke:preview` | pass; healthz `appMode=preview`, `dbReachable`, SHA `f68801d…` | VERIFIED |
| `AH_AUTHENTICATED_ACCEPTANCE=required` retained-tools E2E | 8/8 passed against preview | VERIFIED |
| Production HTML with a non-browser User-Agent | 403 | VERIFIED; does not prove athletes receive 403 |
| Production HTML with a browser User-Agent | `/` `/opportunity-scan` `/proof-sprint` HTTP 200 | VERIFIED |
| Cursor dashboard entries `PREVIEW_DATABASE_ASSERTION` / `PRODUCTION_DATABASE_HOST_FINGERPRINT` | dashboard JSON owner-restricted; not independently edited | UNVERIFIED (dashboard). Effective process env in this run: assertion `confirmed_non_production`, fingerprint = repo production pooler host, `DATABASE_URL` host ≠ that fingerprint | VERIFIED (process env) |
| GitHub Actions secret timestamps / production vars list | HTTP 403 | UNVERIFIED |
| Cloudflare token rotation vs previously exposed token | current token authenticates (`wrangler whoami`); rotation/revocation of the old credential not proven | UNVERIFIED |
| `npm run test:a11y` | not run this pass | SKIPPED — retained-tools E2E included a 320px keyboard drawer check |
| Founder three-family athlete pilot | not run | UNVERIFIED |

## Production Worker / routing

| Item | Value | Classification |
| --- | --- | --- |
| Production Worker name | `athlete-houze` | VERIFIED |
| Current 100% version | `a9aa4411-833d-467b-8cb2-d76cfed6e571` tagged `git-ba4ab5d577c1a2dd5c50187ad0b8acc930dbe46e` | VERIFIED |
| Live `/api/healthz.releaseSha` | `ba4ab5d577c1a2dd5c50187ad0b8acc930dbe46e` | VERIFIED |
| `ok` / `appMode` | `true` / `production` | VERIFIED |
| `dbReachable` | `true` | VERIFIED |
| `legal.ready` / `privateOnboardingAllowed` | `true` / `true` | VERIFIED |
| `authenticatedWorkflowReady` | `true` | VERIFIED |
| `launchReady` on live production | absent (this field is not on `ba4ab5d`) | VERIFIED |
| Opportunity Scan contract | page contains “Athlete Opportunity Scan”; Stripe buy/checkout URL absent | VERIFIED |
| Proof Sprint | `data-proof-sprint-checkout="manual"`; Stripe URL absent | VERIFIED |
| Connected Sites August listing | not used as routing authority | VERIFIED (ignored) |
| Live Stripe | `PROOF_SPRINT_CHECKOUT_URL` empty in production Wrangler/workflow | VERIFIED |

Rollback (do not destroy data): restore Worker version `a9aa4411-833d-467b-8cb2-d76cfed6e571` (`releaseSha:ba4ab5d…`) with Wrangler rollback / versions. Previous GitHub production workflow on `main` remains the deploy path.

## Migrations

| Item | Value | Classification |
| --- | --- | --- |
| Repo journal head | `0032_authenticated_athlete_link_backfill` (33 entries) | VERIFIED |
| New migration in this candidate | none | VERIFIED |
| Preview drizzle ledger row count | 33 | VERIFIED |
| Production migration ledger dump | no production `DATABASE_URL` in this agent (injected URL is not the production fingerprint) | UNVERIFIED |
| Applied this run | none | VERIFIED |
| Inference | current production already runs `ba4ab5d`, which includes 0032, with `dbReachable: true` | Logical inference, not a ledger dump |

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
- Homepage on this SHA keeps Opportunity Scan as the primary public CTA (production `ba4ab5d` still shows the older Proof Sprint button until this SHA is live).

## Runtime configuration (names/status only)

| Setting | This agent | Classification |
| --- | --- | --- |
| Clerk publishable key | `pk_test_` | VERIFIED — correct for preview; must not be copied to production |
| Clerk secret key | `sk_test_` | VERIFIED — preview/testing |
| Production Clerk keys on GitHub | cannot list (403) | UNVERIFIED; current production already authenticates athletes |
| Preview `DATABASE_URL` | Neon host, not equal to production fingerprint | VERIFIED |
| `PREVIEW_DATABASE_ASSERTION` | `confirmed_non_production` | VERIFIED |
| `PRODUCTION_DATABASE_HOST_FINGERPRINT` | matches repo production pooler host; not preview-like | VERIFIED (this process) |
| `--from-env` saver | not used | VERIFIED |
| Live Stripe | empty/manual | VERIFIED |

Operator still needed for Cursor dashboard: convert `PREVIEW_DATABASE_ASSERTION` and `PRODUCTION_DATABASE_HOST_FINGERPRINT` to ordinary Environment Variables with no duplicate Runtime Secret definitions, then confirm effective runtime values. This run’s injected values already matched the required meanings.

## Production acceptance (required for athlete use)

| Flow | Result | Classification |
| --- | --- | --- |
| Public homepage / Opportunity Scan / Proof Sprint | load with browser UA; Scan is the event entry on this SHA’s preview | VERIFIED (public only) |
| Sign-up, consent, guardian handoff | not executed on production | UNVERIFIED |
| Initial save / refresh / sign-out / sign-in / return | preview retained-tools 8/8; not production | VERIFIED (preview) / UNVERIFIED (production) |
| Dashboard next step + Autopilot persistence | preview Autopilot spec passed (same action ID, Home/Autopilot agree, athlete cannot self-approve) | VERIFIED (preview) |
| FitMap save/reopen | included in preview Home→Board→FitMap spec | VERIFIED (preview) |
| Parent/coach access | preview invitation specs passed | VERIFIED (preview) |
| Cross-account isolation | preview coach/parent specs; no production adversarial pass | VERIFIED (preview) / UNVERIFIED (production) |
| Clean-phone / cellular / event Wi-Fi | not performed | UNVERIFIED |
| Founder three-family pilot | not performed | UNVERIFIED |

Missing production-origin authenticated acceptance means this SHA is **not** live for Saturday’s independent athlete use.

## Residual risks

- Concurrent Neon HTTP completion: the row is claimed first; a crash after claim and before domain insert can leave a completed action with missing evidence rather than a duplicate. Missing stays missing.
- Unreviewed training copy is completable as a planning step (`humanReviewRequired: false` on that action). Drill lists that still need review are not presented as a workout.
- Preview `launchReady` is `false` because `authenticatedWorkflowReady` is false on the preview Worker. Production currently reports `authenticatedWorkflowReady: true` without the new `launchReady` field.
- Historical FitMap completions that may have written `coach_outreach` as sent were not inspected (no production PII-safe ledger access). Do not fabricate a repair.

## Next owner actions

1. Merge PR #12 to `main` using existing protections (this triggers the production workflow). Do not merge #9 first.
2. Confirm the production GitHub environment deploy is approved if the `production` environment requires a reviewer.
3. After deploy, confirm live `https://athletehouze.com/api/healthz` has `releaseSha` equal to the merge SHA, `launchReady: true`, and empty `launchBlockers`.
4. Confirm Cloudflare token rotation/revocation in the Cloudflare dashboard (current token works; old-token status unknown).
5. Convert the two Cursor dashboard entries named above if they still disagree with this run’s process env.
6. Run the Friday three-family pilot on production with a non-WR athlete and a little/no-film athlete. Do not coach scores upward.

## Release status

**NOT READY**

Production still serves `ba4ab5d`, not this candidate. Preview acceptance for this SHA passed. The founder athlete pilot has not run. READY FOR EVENT requires both a verified production SHA of this candidate and that pilot. READY FOR ATHLETE PILOT requires authenticated production acceptance on the live origin after merge/deploy.

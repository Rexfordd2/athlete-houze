# Production release decision

Decision: **READY FOR FOUNDER PRODUCTION GO**.

Functional Confidence Index: **0.9825**. This is the weighted share of required cases that were observed, not a probability.

This file does not merge the branch, migrate Production, or deploy the Worker. Those three actions stay blocked until the founder approves the request at the end.

## 1. Frozen release

| Item | Value |
| --- | --- |
| Repository | `Rexfordd2/athlete-houze` |
| Release branch | `release/athlete-houze-production-v1`, published to `origin` and not merged |
| Product SHA | `23d455be0a6b597a9f140d712373dd07160e7f97` |
| Certifying Preview | `https://athlete-houze-mbr571ugq-athleteledger.vercel.app` |
| Preview deployment | `dpl` successor of `athlete-houze-mbr571ugq`. `/api/healthz` reports that SHA, `appMode` `preview`, `dbReachable` true, `legalReady` true |
| Older Preview | `https://athlete-houze-bintjs21t-athleteledger.vercel.app` serves `ef4224bb` and does not certify this SHA |
| Live Production SHA | `be7e9a564eee7528d9e4fa92bcf41297aa8be394` on `https://athletehouze.com`. Rechecked 28 Oct 2026 after packaging. Unchanged |
| Excluded | PR #58, migration `0043`, live Stripe, automatic outreach |

The acceptance harness change in `e2e/p3-qa/journeys.spec.ts` is not in `23d455be`. It changes how the test selects an unused height and an unstarted Message Studio school. It does not change application source. The Preview and the Cloudflare package both bake `23d455be`.

Vercel Deployment Protection stayed enabled. The Playwright run used the origin-scoped protection bypass. No Production database credential was given to Playwright.

## 2. Feature scope

In this release:

- Athlete onboarding and Clerk authentication
- Athlete Graph and Athlete Passport
- Intelligence
- Recruiting Board and Recruiting FitMap
- AI Autopilot with human review, including guardian approval
- Parent and coach authorization
- Message Studio, copy only, no automatic send
- Free Athlete Opportunity Scan
- Founding Athlete Proof Sprint by reservation and manual payment
- Connected Apps as a read-only directory of existing source evidence

Held out:

- Migration `0043_partner_consent_grants` and PR #58 partner-consent grants
- Live card billing. `ENABLE_LIVE_BILLING` is not set. `PROOF_SPRINT_CHECKOUT_URL` is empty in `wrangler.jsonc`. The certifying Preview renders `data-proof-sprint-checkout="manual"`
- Automatic coach outreach
- GameSpeed, NIL Base, and unfinished partner onboarding as launch requirements
- Operator and demo mutation surfaces

## 3. Credential and target checks

The Development secret in `e2e/.env.clerk.testing.local` is an `sk_test_` key. Clerk accepted it for the Development instance whose Frontend API is `outgoing-mite-62.clerk.accounts.dev`. A duplicate later `sk_test_` line in that gitignored file had been rejected with `clerk_key_invalid` and was removed. The value was not printed, uploaded, or committed.

`npx playwright test --config playwright.p3-qa.config.ts` with `AH_AUTHENTICATED_ACCEPTANCE=required` then created genuine browser sessions. Clerk setup passed. Signed-in `/api/auth/check` returned 200. After sign-out it returned 401, and the signed-out intelligence read was denied.

The certifying Preview was given the P3 QA database, not Production. Before the suite, the connection was the pooler host `ep-rapid-moon-b8fiiy1m`, database `athlete_houze_p3_qa`, project `empty-mountain-92760238`, branch `br-jolly-king-b85xxdhs`. A later read-only census still showed that host and database, 6 users, 6 athletes, and 43 journal rows. The QA football, basketball, and volleyball profiles were created on 21 Oct 2026, so this run reused them.

Preview `launchReady` is false only because `authenticated_workflow_not_ready`. That flag is false unless `AUTHENTICATED_WORKFLOW_READY=true`. Production currently reports it true. `keep_vars` is true, so a later deploy keeps the existing Worker variables.

## 4. Functional acceptance

One uninterrupted command:

`npx playwright test --config playwright.p3-qa.config.ts`

Target: `https://athlete-houze-mbr571ugq-athleteledger.vercel.app`

Result on 28 Oct 2026, about 9:31 PM Pacific: **18 passed, 0 failed, 9.7 minutes, exit 0.**

| Suite | Result |
| --- | --- |
| Clerk setup | Passed, 1.3s |
| Connected Apps, role-scoped directory | Passed, 27.4s |
| New athlete setup | Passed, 1.5m |
| Returning athlete session | Passed, 20.4s |
| Guardian manages two athletes | Passed, 44.5s |
| Authorized coach permissions | Passed, 49.4s |
| Graph measurements and history | Passed, 17.7s |
| FitMap save and comparison | Passed, 24.8s |
| Recruiting Board create and resume | Passed, 48.1s |
| Message Studio draft and copy | Passed, 20.5s |
| Autopilot completion | Passed, 26.6s |
| Consent withdrawal and revoked access | Passed, 14.9s |
| Switching athletes | Passed, 24.8s |
| Offline retry | Passed, 11.1s |
| Mobile and desktop navigation | Passed, 39.9s |
| Cross-source evidence in Intelligence | Passed, 25.6s |
| NIL Roster and Vanta sender delivery, unpaired deliveries held | Passed, 29.4s |
| Guardian approves, athlete completes | Passed, 39.1s |

An earlier run on the same SHA, before the Preview recruiting-engine token was set and before the harness corrections, was 15 passed and 3 failed. The failures were an exhausted integer height range, a missing Preview engine token that made board build return 503, and Message Studio already showing a saved draft. The token was added to the branch Preview environment. The harness was corrected. The uninterrupted rerun above is the acceptance run. The 15/18 run is not.

Additional checks on that same Preview, after the suite:

| Check | Result |
| --- | --- |
| `/api/healthz` | 200, SHA `23d455be0a6b597a9f140d712373dd07160e7f97`, database reachable, legal ready |
| Free Opportunity Scan | Intake completed. `POST /api/recruiting-board/build` returned 202. The game plan rendered. The result text had no guaranteed-scholarship, guaranteed-NIL, or guaranteed-income language |
| Proof Sprint | 200. All six deliverables present. Checkout attribute `manual`. Reservation link is a `mailto:` with the reservation subject. Copy says nothing on the page charges a card and the sprint does not promise or guarantee outcomes. No Stripe host |
| `/sign-up` and `/sign-in` | 200. Clerk Frontend API is `outgoing-mite-62.clerk.accounts.dev`. Publishable key is `pk_test_`. No secret key and no database URL |
| `/privacy` and `/terms` | 200. Titles and versions `privacy-2026-09-05` and `terms-2026-09-05` are in the document |
| Passport for the synthetic football athlete | Status `pending_review`, publication eligible `false`, review `needs_review`. Publish is disabled. The page says reviewer approval is required. Create share link is disabled |

The coach journey also denied direct navigation to Passport, Graph, Intelligence, and Autopilot, and denied that coach's reads and writes of both athletes' private APIs. Research-save rows did not change.

Message Studio stored the edited draft and left `manually_sent_at` null. The returning-session journey reloaded the same athlete, sport, position, and additional sports after sign-out and a new sign-in.

## 5. Functional Confidence Index

Required cases were fixed before scoring. A case that was not executed scores 0. Unit tests are not in this index.

| Category | Weight | Required | Passed | Proportion |
| --- | ---: | ---: | ---: | ---: |
| Core customer workflows | 0.35 | 20 | 19 | 0.95 |
| Data persistence and correctness | 0.25 | 8 | 8 | 1 |
| Authentication, authorization, privacy | 0.20 | 11 | 11 | 1 |
| Mobile, accessibility, resilience | 0.10 | 3 | 3 | 1 |
| Build, deployment, integration | 0.10 | 7 | 7 | 1 |

Index = (0.95 × 0.35) + (1 × 0.25) + (1 × 0.20) + (1 × 0.10) + (1 × 0.10) = **0.9825**.

Core cases are the 14 journeys, Connected Apps, the guardian approval lifecycle, the NIL Roster/Vanta sender check, the Opportunity Scan, and the Proof Sprint page. All 19 passed. The twentieth case is a completed publish of an approved Passport. It did not run. The synthetic passport is waiting for review and is not eligible, and both publish and share stay disabled. That refusal is scored under authentication, not as a successful publish.

Persistence cases, all passed in the suite or the scan: two new height rows with unit, source, and timestamps still visible after leaving the Graph; FitMap save; Recruiting Board resume; Message Studio draft with `manually_sent_at` null; Autopilot completion; consent withdrawal still revoked on the next load; returning sign-in reloads the same profile; the scan result rendered from the 202 build.

Authentication cases, all passed: Development credential accepted for `outgoing-mite-62`; Clerk setup and signed-in browser sessions; `/api/auth/check` 200 then 401 after sign-out; signed-out private read denied; coach denied the other athlete and the authorized athlete's private APIs, with research saves unchanged; guardian manages two athletes; switching athletes changes the scoped record; consent withdrawal removes access; Connected Apps stay role-scoped; public pages contain no secret and no database URL; unapproved Passport cannot be published or shared.

Mobile and resilience cases, all passed: the navigation journey at phone, tablet, and desktop widths, including a visible keyboard focus ring and a measurement saved from the keyboard; offline retry; the journey error watcher stayed clean.

Build cases, all passed: `npm ci`, `tsc --noEmit`, ESLint, full Vitest, `next build --webpack`, `npm run build:sites`, and the production-tree audit. The audit result is recorded in the next section. Its two moderate findings are the known non-blocking set, so the case is passed rather than unverified.

These were not given a pass, and they are not in the denominator above:

- A brand-new Clerk registration was not created. The suite signed in the existing synthetic athlete, guardian, and coach.
- Clerk's session lifetime was not waited out. Sign-out is the session-end control that was executed.

## 6. Source, audit, and Cloudflare package

Run on 28 Oct 2026 against this working tree. `npm ci` used the lockfile. Node is `v22.11.0` and printed an engine warning for packages that want `^22.12` or `^22.13`. Install completed.

| Check | Result |
| --- | --- |
| `npm ci` | Passed. 810 packages. Full tree: 19 vulnerabilities (8 moderate, 9 high, 2 critical) |
| `tsc --noEmit` | Passed |
| ESLint | Passed |
| Vitest | 246 files passed, 4 skipped. 2779 tests passed, 24 skipped |
| `next build --webpack` | Passed. Next.js 16.4.2. It warns that `middleware` should move to `proxy`. OpenNext still builds the Edge file, so it was not renamed |
| `npm run build:sites` | Passed. `@opennextjs/cloudflare` baked `23d455be0a6b597a9f140d712373dd07160e7f97`, scanned 2044 files, 0 advisory findings, and removed one forbidden `tools` path. Windows printed OpenNext's compatibility warning. The package was not uploaded |
| `npm audit --omit=dev` | 2 moderate, 0 high, 0 critical. `baseline-browser-mapping` and `fflate` via `three-stdlib`. `npm audit fix` was not run |

The two critical findings are Tinypool through Vitest. They are not in the production tree. The production publishable key baked into the package is the `pk_live_` key whose Frontend API host is `clerk.athletehouze.com`, the same key the live site already serves. The secret was not passed to the build. `.env.production.release.local` is not present; the build took the matching key from the local environment.

`keep_vars` is true on Worker `athlete-houze`. Routes are `athletehouze.com` and `www.athletehouze.com`. `PROOF_SPRINT_CHECKOUT_URL` is empty. The package was not deployed. Production `/api/healthz` still reports `be7e9a564eee7528d9e4fa92bcf41297aa8be394`, `launchReady` true, and legal configuration ready.

## 7. Migration rehearsal

The rehearsal on `br-old-king-ad7nuvl7` was not run again.

It remains the evidence for migrations 0039–0042. Parent `br-wispy-mud-adomcgko`, direct endpoint `ep-divine-truth-adzal9hb`, database `neondb`. Apply then skip: users 18, athletes 17, journal 39 then 43, stamps `1784000000039` through `1784000000042`, newest `created_at` still `1790276503119`, identity hashes `3ad87c532c0d0b66` and `9514b056eb665236` unchanged. A later read of Production `ep-rough-shadow-adoal8x9` still had 39 journal rows. Production was not migrated.

`scripts/production-preserving-upgrade.mts` still refuses `--apply` unless `--rehearsal` is also set, and the rehearsal allowlist is only `br-old-king-ad7nuvl7` on `ep-divine-truth-adzal9hb`. A Production apply is not available from the current command. That refusal stays until the founder approval below.

## 8. Rollback

Worker: restore the deployed artifact `be7e9a564eee7528d9e4fa92bcf41297aa8be394` if a future deploy fails `/api/healthz`, legal readiness, manual Proof Sprint mode, or the baked SHA. Do not point `athletehouze.com` at a new script before those checks pass. `keep_vars` must stay true so the deploy does not replace Worker secrets.

Database: `buildDataPreservingRollback` is valid only before any customer `athlete_id` is assigned and before any additional sport is saved. It restores the `football` default and `NOT NULL` while every `primary_sport` is still filled, and it drops `athlete_id` only while every value is null. It does not delete users, athletes, consent, or recruiting rows. The rehearsal branch is not the Production rollback target.

## 9. GO gates

| Gate | Result |
| --- | --- |
| Functional Confidence Index at least 0.90 | 0.9825 |
| Launch-critical workflows in the acceptance suite | 18 of 18, plus the scan and the manual Proof Sprint |
| Authentication, privacy, authorization, and data isolation | 11 of 11 required cases |
| Unresolved P0 or P1 defects | None |
| 14 core journeys in one uninterrupted run | Passed inside the 18-test run |
| No live payment and no automatic outreach | Manual checkout, empty Stripe URL, `manually_sent_at` null |
| Exact SHA and QA database | SHA `23d455be` on the certifying Preview. QA host `ep-rapid-moon-b8fiiy1m`, database `athlete_houze_p3_qa` |
| Rehearsal evidence | Still the passed apply-then-skip on `br-old-king-ad7nuvl7`. Not rerun |
| Cloudflare package and rollback | Package built and not uploaded. Rollback target remains `be7e9a56` |

## 10. Noncritical limitations

- The synthetic football Passport was not published. It is `pending_review`, not eligible, and sharing stays disabled until a reviewer approves it.
- This run did not register a new Clerk user and did not wait out the session lifetime.
- Production dependency audit still reports two moderate advisories.
- OpenNext prints a Windows compatibility warning. The GitHub workflow builds on Ubuntu.
- Next.js warns that `middleware.ts` is deprecated in favor of `proxy`. The file stays because OpenNext builds it.
- PR #58, migration 0043, live billing, and unfinished partner onboarding stay out of this release.

## 11. Founder approval request

Approve all three of the following together. Do not approve one of them alone.

1. Release SHA `23d455be0a6b597a9f140d712373dd07160e7f97` on `release/athlete-houze-production-v1`. Merge that SHA to `main`. The workflow `Deploy Athlete Houze production` refuses every ref except `main`.
2. Apply migrations 0039, 0040, 0041, and 0042 on the direct Production host `ep-rough-shadow-adoal8x9`, database `neondb`, project `spring-king-25884763`, using the rehearsed preserving plan. The current script will refuse that apply. The approval has to include a reviewed production-target invocation for that host only. Do not apply 0043. Do not use the rehearsal branch as the Production database.
3. After that merge and that schema apply, run GitHub `workflow_dispatch` for `Deploy Athlete Houze production` from `main`. The workflow bakes `github.sha`, deploys Worker `athlete-houze`, and checks manual Proof Sprint mode. `PROOF_SPRINT_CHECKOUT_URL` stays empty. `keep_vars` stays true.

Until that approval is explicit, do not merge, do not migrate Production, and do not deploy the Worker.

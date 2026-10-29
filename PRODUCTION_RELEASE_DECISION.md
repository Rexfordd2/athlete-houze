# Production release decision

Decision: **NO-GO**.

Do not merge, do not migrate Production, and do not deploy the Worker. The migration rehearsal did not execute, and the authenticated suite did not start. This file does not authorize those actions.

## 1. Frozen release

| Item | Value |
| --- | --- |
| Repository | `Rexfordd2/athlete-houze` |
| Release branch | `release/athlete-houze-production-v1`, published to `origin` and not merged |
| Reviewed candidate | `ef4224bbf1758478d9d833494b05980337a38a53` |
| Procedure commit | `87f3ca383799f32e4359f89b75489672c4095e6f` |
| Branch-pin commit | `83c30d7ce08c1fc43408688fbfce543b90dd41e5` |
| Candidate source | PR #55, `cursor/unified-athlete-houze-ux-20261018` |
| Excluded | PR #58, `08c0dfdb8b5f50d029f24d3b03d8fe365fc7c90e`. Not an ancestor of the release branch. |
| Live Production SHA | `be7e9a564eee7528d9e4fa92bcf41297aa8be394` on `https://athletehouze.com` |
| Frozen Preview | `https://athlete-houze-bintjs21t-athleteledger.vercel.app` reports `releaseSha` `ef4224bbf1758478d9d833494b05980337a38a53`, `appMode` `preview`, `dbReachable` true |

The procedure commit is `87f3ca383799f32e4359f89b75489672c4095e6f`. It is ahead of `ef4224bb` by the migration procedure, the OpenNext pin, the Zod pin, and the first decision. `83c30d7ce08c1fc43408688fbfce543b90dd41e5` limits rehearsal writes to `br-old-king-ad7nuvl7`. Do not merge the branch. PR #58 stays out.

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
- Live card billing. `ENABLE_LIVE_BILLING` is not set. `PROOF_SPRINT_CHECKOUT_URL` is empty. The live Proof Sprint page exposes `data-proof-sprint-checkout="manual"` and no Stripe checkout URL
- Automatic coach outreach
- GameSpeed, NIL Base, and any unfinished partner onboarding as launch requirements
- Operator and demo mutation surfaces. Customer navigation does not list them. `ENABLE_DEMO_MUTATIONS` and `ENABLE_OPERATOR_UI` stay off

No customer rows are deleted by this release.

## 3. Authenticated acceptance

Target: the frozen Preview above. The suite is `npx playwright test --config playwright.p3-qa.config.ts`.

Result on 28 Oct 2026, 6:50 PM Pacific: **0 passed, 1 failed, 17 did not run.**

Clerk setup failed before any journey. Clerk returned `clerk_key_invalid` for the Development secret in `e2e/.env.clerk.testing.local`. The 14 customer journeys, the autopilot guardian-approval test, the Connected Apps test, and the NIL Roster/Vanta sender test did not start. They are not passes.

Recheck on 28 Oct 2026, 8:10 PM Pacific, against the same frozen Preview: health returned the frozen SHA `ef4224bbf1758478d9d833494b05980337a38a53`, `appMode` preview, and `dbReachable` true. The sign-in page returned HTTP 200. That status is not an authenticated session.

The Preview publishable key and the local `pk_test_` key both belong to the Clerk Development instance `outgoing-mite-62.clerk.accounts.dev`. The local file has two `sk_test_` values. Both are 50 characters. Clerk's Backend API rejected both with HTTP 401 `clerk_key_invalid`. The Preview HTML contains no secret key. The Clerk dashboard in this browser is signed out, so the current secret was not readable. No mock session was created, and the 14-journey suite was not started again.

The credential that matches this Preview is the current Development secret key (`sk_test_`) from the Clerk instance whose Frontend API is `outgoing-mite-62.clerk.accounts.dev`. A Production `sk_live_` key is the wrong credential.

## 4. Source checks

Run on this working tree after `npm ci`, then again after the dependency pins.

| Check | Result |
| --- | --- |
| `npm ci` | Passed. 821 packages on the first install. Node `v22.11.0` prints an engine warning for packages that want Node `^22.12` or `^22.13`. Install completed. |
| TypeScript `tsc --noEmit` | Passed, including after the dependency pins |
| ESLint | Passed on the release source |
| Vitest | Passed twice. 246 files passed, 4 skipped. 2779 tests passed, 24 skipped |
| `next build --webpack` | Passed twice. Next.js 16.4.2. Middleware remains `middleware.ts` because OpenNext still builds that Edge file |
| Cloudflare/OpenNext package | Passed twice. Second package used `@opennextjs/cloudflare@1.20.2`, scanned 2044 files, 0 advisory findings, and removed one forbidden `tools` path. Windows printed OpenNext's Windows compatibility warning. The baked SHA was `ef4224bb` because that was HEAD during the build. The GitHub production workflow bakes the checkout SHA at deploy time |
| `npm audit` | Full tree after the pins: 19 vulnerabilities (8 moderate, 9 high, 2 critical). Production tree (`npm audit --omit=dev`): 2 moderate, 0 high, 0 critical |

The two critical findings are Tinypool advisories reached through Vitest. They are the test runner, not the Worker. The nine remaining highs are dev or build tools (Wrangler, Vite, esbuild, PostCSS, js-yaml, browserslist, and related packages). `npm audit fix --force` was not used.

`@opennextjs/cloudflare` is pinned to `1.20.2`, the first release outside GHSA-2vc4-c4r6-p6v6 (cache interception bypassing middleware on encoded paths, vulnerable through 1.20.1). Later 1.20 releases require Wrangler `^4.125` or `^4.148`. This release keeps Wrangler `4.103.0`, which satisfies the `1.20.2` peer `^4.86.0`. Zod is `^4.6.7`, which is outside the production-tree memory advisory for Zod `<4.6.6`.

Two moderate findings remain in the production tree: `baseline-browser-mapping` and `fflate` via `three-stdlib`. They are not launch blockers.

This session re-ran TypeScript, ESLint on the rehearsal files, and the 6 production-preserving unit tests. All passed. The full Vitest suite and the OpenNext package were not rebuilt for the branch-pin change.

## 5. Migration rehearsal

Read-only inspection of Production `neondb` on `ep-rough-shadow-adoal8x9-pooler`, with `transaction_read_only=on`, on 28 Oct 2026:

| Fact | Value |
| --- | --- |
| Users | 18 |
| Athletes | 17 |
| Journal rows | 39 |
| User id hash | `3ad87c532c0d0b66` |
| Athlete-to-user hash | `9514b056eb665236` |
| `primary_sport` | `NOT NULL DEFAULT 'football'`. 17 football, 0 null |
| 0039, 0040, 0041, 0042 | absent, not partial |
| `partner_consent_grants` | absent. 0043 is not in the release journal |
| Duplicate research-save keys | 0 |
| Duplicate open verification keys | 0 |
| Newest journal `created_at` | `1790276503119` |
| Wall-clock threshold | `1784100000000` |
| Files Drizzle Kit would apply | none of 0039–0042 |

Drizzle applies a migration only when the newest journal `created_at` is older than that file's journal timestamp. Production's stamps are wall-clock values from the earlier `prod-backup-and-migrate` scripts, and those stamps are newer than `1784000000039` through `1784000000042`. Drizzle Kit will skip 0039–0042. The populated procedure does not call Drizzle Kit and does not rewrite the old journal rows, because those hashes do not all match the files Drizzle would re-execute. New rows for 0039–0042 are inserted with each file's journal `when`, which does not become the newest stamp and does not push the wall clock further forward.

The planned apply is additive:

- 0039 adds nullable `athlete_id` columns and partial unique indexes. Existing research saves and verification requests stay unassigned. There is no backfill.
- 0040 creates empty `athlete_additional_sports`.
- 0041 drops the `football` default and `NOT NULL` on `athletes.primary_sport` without rewriting the 17 stored values.
- 0042 widens the additional-sport check. The table is empty, so no row changes.

Preservation counts from the same read-only pass: guardians 1, athlete-user relationships 19, consent records 22, research saves 17, verification requests 1, recruiting sessions 63, recruiting messages 4, athlete observations 130, autopilot actions 12, support check-ins 0, source connect intents 0.

A second read-only inspection on 28 Oct 2026, 8:10 PM Pacific, used the pooled Production host with `transaction_read_only=on`. The census, hashes, preservation counts, and absent 0039–0042 objects were unchanged. Production was not migrated.

The founder created rehearsal branch `br-old-king-ad7nuvl7` in project `spring-king-25884763`, parent `br-wispy-mud-adomcgko`. This session did not create another Neon branch. The direct connection string for that child was not obtained. `neonctl` has no stored credential. `npx neonctl auth` reached the Neon login page, and GitHub is the last-used sign-in, but this browser has no Neon or GitHub session. No password was entered. `--rehearsal --apply` was therefore not run, and the idempotent skip was not demonstrated on Neon data.

Before any connection, the script refused three unauthorized targets:

- Production parent branch `br-wispy-mud-adomcgko` on the live pooled host: live endpoint, production branch, and pooler.
- Branch id `br-old-king-ad7nuvl7` on that same live host: live endpoint and pooler.
- Any other branch id, including `br-some-other-child`: not `br-old-king-ad7nuvl7`.

The rehearsal allowlist is now that exact branch id. Unit tests for the planner passed, 6 tests. TypeScript and ESLint passed for this change. The empty-database P3 QA planner still refuses 18 users and 17 athletes. It was not modified to accept Production.

## 6. Data preservation

The procedure refuses a first apply unless the census is 18 users, 17 athletes, and 39 journal rows, with no duplicate research or verification keys and no already-assigned `athlete_id`. A second apply is a skip and may keep athlete scope that customers assign later. Identity hashes are compared inside the advisory-lock transaction `8390042`. Statements containing `TRUNCATE`, `DELETE FROM`, `DROP TABLE`, or `UPDATE ... SET` are refused for the forward apply.

The rollback builder keeps customer rows. It refuses if any `athlete_id` is assigned, if any `primary_sport` is null, or if any additional sport was saved. The unit test checks that the SQL has no `DELETE FROM` and no `TRUNCATE`. That rollback was not executed on Neon. The rehearsal child was not connected, so there is no postflight data-diff from an apply.

## 7. Cloudflare readiness

| Check | Result |
| --- | --- |
| Account and Worker | Worker name in `wrangler.jsonc` is `athlete-houze`. Routes are `athletehouze.com` and `www.athletehouze.com`. `www` returns 301 to the apex. The live response `Server` header is `cloudflare` |
| Current release | `be7e9a564eee7528d9e4fa92bcf41297aa8be394`, `appMode` production, `dbReachable` true, legal configuration ready, `authenticatedWorkflowReady` true, `launchReady` true, `demoReadonly` true |
| Package | Local OpenNext build succeeded. It was not uploaded |
| Domain | Not moved. No `wrangler` login is present on this machine |
| Workers.dev staging | Not created. `wrangler.jsonc` allows `workers_dev`, and deploying it needs the Cloudflare API token |

This session did not rebuild or upload the Worker. The package result above still describes the product commit. The branch-pin change does not alter the Worker.

`keep_vars` is true. A later deploy must not replace Worker secrets. GitHub environment `Production` has `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, and a `pk_live_` `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` variable. The Worker secret for the matching Clerk secret key is not in that environment list. The live site loads Clerk from `clerk.athletehouze.com`, which shows a publishable key is deployed. This session did not read the Worker secret.

## 8. Credential readiness

| Credential | State |
| --- | --- |
| Production database, pooled | Present locally. Used only for read-only inspection |
| Production database, direct | Not in the local env files. Required before any schema change |
| Neon API | No stored neonctl credential. Login is waiting on the founder's GitHub session. The rehearsal branch exists; its direct connection string was not read |
| Clerk Development | Preview and local publishable keys are the instance `outgoing-mite-62.clerk.accounts.dev`. Both local `sk_test_` values are rejected with `clerk_key_invalid` |
| Clerk Production publishable | `pk_live_` is on the live site and in the GitHub Production variable. Not copied into this file |
| Clerk Production secret | Not available locally and not listed in GitHub Production secrets. Not read |
| Cloudflare API token | Present as a GitHub Production secret. Not available in this shell, so the artifact was not staged |

## 9. Rollback

Worker: the deployed rollback target is the current Production artifact, SHA `be7e9a564eee7528d9e4fa92bcf41297aa8be394`. If a future deploy fails `/api/healthz`, legal readiness, manual Proof Sprint mode, or the baked SHA, restore that artifact with Wrangler rollback. Do not assign `athletehouze.com` to a new script until those checks pass.

Database: do not apply 0039–0042 on the production endpoint. The rehearsal on `br-old-king-ad7nuvl7` has not run. If a later production apply must be reversed before customers write `athlete_id` or additional sports, use `buildDataPreservingRollback`. It restores the `football` default and `NOT NULL` only while every `primary_sport` is still filled, and it drops `athlete_id` only while every value is null. It does not delete users, athletes, consent, or recruiting rows. If any athlete scope has been saved, rollback stops.

## 10. Blockers

### External credential / permission

1. Neon. Finish the GitHub sign-in already requested by `npx neonctl auth`. Do not create another branch. Then provide the direct, unpooled connection for the existing child only, without putting the password in git or chat:

```text
PRODUCTION_REHEARSAL_ASSERTION=confirmed_production_derived_rehearsal
PRODUCTION_PRESERVING_AUTHORIZATION=authorized_production_derived_0039_0042
PRODUCTION_REHEARSAL_PROJECT_ID=spring-king-25884763
PRODUCTION_REHEARSAL_PARENT_BRANCH_ID=br-wispy-mud-adomcgko
PRODUCTION_REHEARSAL_BRANCH_ID=br-old-king-ad7nuvl7
DATABASE_URL=<direct connection string for br-old-king-ad7nuvl7>
npx tsx scripts/production-preserving-upgrade.mts --rehearsal --apply
```

The host must not be `ep-rough-shadow-adoal8x9`. Run it a second time and expect `skip`. Confirm the user hash stays `3ad87c532c0d0b66` and the athlete-link hash stays `9514b056eb665236`.

2. Clerk Development. Replace `CLERK_SECRET_KEY` in `e2e/.env.clerk.testing.local` with the current secret key from the Development instance `outgoing-mite-62.clerk.accounts.dev`. That is the instance on the frozen Preview. Do not take a Production secret from Vercel. Rerun the P3 QA Playwright config against `https://athlete-houze-bintjs21t-athleteledger.vercel.app`. A pass is 14 journeys plus the guardian-approval, Connected Apps, and sender checks that the config includes. A redirect or an HTTP 200 is not a pass.

### Production authorization

Not requested. The rehearsal apply and the authenticated suite have not passed, so there is no founder GO. After both pass, one approval can cover the tip of `release/athlete-houze-production-v1`, the 0039–0042 apply on the direct Production host, and the Cloudflare workflow `Deploy Athlete Houze production` from `main`. That workflow already refuses a non-empty Proof Sprint checkout URL. This decision does not grant that approval.

### Optional post-launch

- PR #58 and migration 0043
- GameSpeed, NIL Base, and broader partner onboarding
- Wrangler newer than 4.103.0 and OpenNext newer than 1.20.2
- The two remaining moderate production-tree advisories

### Engineering defect

None remain in the checks that ran. The release is not **READY FOR FOUNDER PRODUCTION GO**, because the rehearsal apply did not run and the authenticated suite did not pass.

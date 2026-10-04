# Mainline reconciliation — 2026-10-03

This record covers the main-based candidate only. It does not import the unrelated production history.

## Baseline

| Item | Value |
| --- | --- |
| Main baseline SHA | `51fccdbafc093bee091e7e0925825032946bb63a` |
| Main moved during this task | No. `origin/main` was still that SHA. |
| Live production SHA | `be7e9a564eee7528d9e4fa92bcf41297aa8be394` |
| Unrelated-history finding | No merge base. Candidate root and main root differ. Do not merge `be7e9a5` into main. |
| Mainline branch | `recovery/mainline-reconciliation-20261003` |
| Mainline candidate SHA | `5611aade755e79a9d34d1cff5dba4684cc1c638a` |
| Ancestry | `git merge-base --is-ancestor` of the main baseline into the candidate returned success. `git merge-base origin/main` and the candidate returns the main baseline. |
| Remote branch | `origin/recovery/mainline-reconciliation-20261003` |
| Remote SHA | `5611aade755e79a9d34d1cff5dba4684cc1c638a` |
| Bundle | `C:\opt\cursor\artifacts\athlete-houze-mainline-5611aad.bundle` |
| Bundle SHA-256 | `f2ce60e90c9f58e7f746a1b8f4673206ab69a80b310d7e2633254e8fd8d67c9e` |
| Bundle verify | Complete history. HEAD is the mainline candidate. |

## Semantic reconciliation

Full table: `docs/recruiting-transfer/reconciliation/MAINLINE_RECONCILIATION_MATRIX.md`.

Already present on main and left in place: Recruiting Board, FitMap, Clerk provisioning, athlete ownership, middleware, preview and production env guards, package lockfile, migrations through `0038`.

Ported onto main by adapting the existing implementation: fail-closed loopback connect timeout, Graph and Intelligence operation deadlines, and the recruiting-transfer rehearsal startup gate.

Intentionally not ported: unrelated `be7e9a5` history, FitMap overlap, middleware localhost exception, transfer sender, pairing, NIL receiver, package proof scripts, and migrations `0039`–`0042`.

## Files modified on the mainline branch

- `src/db/loopback-connect-timeout.ts`
- `src/db/loopback-connect-timeout.test.ts`
- `src/db/client.ts`
- `src/app/dashboard/athlete-graph/page.tsx`
- `src/app/dashboard/intelligence/page.tsx`
- `src/lib/recruiting-transfer/rehearsal-gate.ts`
- `src/lib/recruiting-transfer/rehearsal-gate.test.ts`
- `src/instrumentation.ts`
- `docs/recruiting-transfer/reconciliation/MAINLINE_RECONCILIATION_MATRIX.md`

## Migration audit

No production SQL was run. The production publish of `be7e9a5` did not apply candidate migrations `0039`–`0042`, and this runtime does not execute that schema.

| Migration | Main state | Candidate state | Prod state | Action |
| --- | --- | --- | --- | --- |
| `0038_unified_operating_system` | Present. Last journal entry. | Present | Established production journal | Preserve |
| `0039_recruiting_transfer_outbox` | Absent | Present | Not applied | Do not port |
| `0040_recruiting_transfer_bound_ack` | Absent | Present | Not applied | Do not port |
| `0041_recruiting_pairing_fences` | Absent | Present | Not applied | Do not port |
| `0042_recruiting_revocation_receipts` | Absent | Present | Not applied | Do not port |

Schema change required: no. Classification is not `MIGRATION REVIEW REQUIRED`.

## Local validation

| Gate | Result |
| --- | --- |
| Timeout, deadline, rehearsal, application-config, middleware, ownership, recruiting-transfer, FitMap overlap, Graph, Intelligence, preview-env | Targeted suites passed, including 13 timeout tests, 3 rehearsal tests, 21 middleware tests, 42 ownership tests, and 19 intelligence-spine tests. |
| Full `npm test` | 211 files passed, 2 skipped, 1 failed. 2568 tests passed, 8 skipped. |
| Unrelated failure | `src/lib/deployment/launch-readiness.test.ts` expected a bash workflow guard to exit 0. On this Windows host `bash` fails with `0x8007274c`. The test and workflow file were not changed. |
| TypeScript | `npx tsc --noEmit` passed after removing a stale `.next` tree that referenced an unported route. |
| Lint | Passed. 10 existing warnings, 0 errors. |
| Production build | Passed. |
| Preview build | Passed for `5611aad`. |
| Local authenticated routes | NOT RUN. The only loopback database is the unrelated candidate schema, and the hosted local env file must not be used for this proof. |
| Local browser isolation | NOT RUN. Hosted preview is the browser proof. |

## Hosted preview

| Item | Value |
| --- | --- |
| Worker | `athlete-houze-football-beta-preview` |
| Previous version | `4bc915b8-f946-47ad-86c5-b7708a26c38f` |
| Previous deployment | `a40eb2b5-acd5-4c75-83ec-139b20ca0277` |
| New version | `6ac59f61-612e-4ee5-892f-cde4e9f21aa7` |
| New deployment | `6f858817-6699-4e8f-b800-c823c2919231` |
| releaseSha | `5611aade755e79a9d34d1cff5dba4684cc1c638a` |
| Transfer mode | Absent |
| Public | Beta and workers.dev `/api/healthz` returned HTTP 200, `appMode=preview`, matching releaseSha, no redirect onto the production host. |
| Runtime | `APP_ENV=preview`. Hosted connect timeout and deadlines stay at the non-local contract. Rehearsal denied. Database classified hosted non-production. |

Clerk test sign-in used two synthetic preview users. Passwords, tokens, and full user ids are omitted.

| Check | Result |
| --- | --- |
| Auth | Account A signed in, completed adult football setup, and reached the dashboard. |
| Recruiting Board | Best 25 rendered for session prefix `53b7bbd1`. One target was set to source verified. Reload kept 1 source-verified row and 24 needs-review rows. |
| Account B read | Signed in as the second synthetic user. Opening Account A's board URL returned Not found, showed no schools, and paused board actions. |
| Account B Graph | Graph identity was Account B's own QB / CA profile. Account A's WR / TX selection was not the saved identity. |
| Account B Intelligence | Deterministic brief. Next action was to finish Account B's own recruiting profile, not Account A's source-confirmation action. |
| Account A retention | After signing back in, the same board still showed 1 source-verified row and 24 needs-review rows. |
| Graph for Account A | HTTP page load succeeded. Owned identity rendered. Sources listed Recruiting Board as a first-party source. No timeout. |
| Intelligence for Account A | Page load succeeded. Brief labeled deterministic. Gaps named missing evidence. No timeout and no other account's board. |

## Production non-impact

| Item | Before | After |
| --- | --- | --- |
| Production SHA | `be7e9a564eee7528d9e4fa92bcf41297aa8be394` | `be7e9a564eee7528d9e4fa92bcf41297aa8be394` |
| Production Worker | `athlete-houze` version `e8bb470e-8508-4d1e-a745-e7f096432f00`, deployment `2e3600a1-ad52-40f3-b0d3-b178573049dd` | Unchanged. No production deploy was run. |
| Apex health | HTTP 200, `appMode=production`, `ok=true`, `dbReachable=true`, `launchReady=true` | Same after preview validation |
| www health | Follows to apex and reports the same production SHA | Same |
| Production database | No write, no migration | No write, no migration |

## Pull request

| Item | Value |
| --- | --- |
| Number | 42 |
| URL | https://github.com/Rexfordd2/athlete-houze/pull/42 |
| Base | `main` |
| Head | `recovery/mainline-reconciliation-20261003` |
| Head SHA | `5611aade755e79a9d34d1cff5dba4684cc1c638a` |
| Merge status | NOT MERGED |
| Verify workflow | Pass. Run `37224986132`, job `verify`, 6m25s. Typecheck, lint, test, and `npm run build` passed on Ubuntu. |
| Vercel status | Pass. That status is not the Cloudflare production Worker. |

The repository verify workflow does not deploy production. Production deploy remains manual `workflow_dispatch` on `main` only. The local Windows bash failure in `launch-readiness.test.ts` did not fail this Ubuntu run.

## Fresh confirmation after the preview publish

Read-only checks after the local preview env file was restored. No second deploy was run.

| Check | Result |
| --- | --- |
| Latest preview deployment | `6f858817-6699-4e8f-b800-c823c2919231`, created `2026-10-04T18:23:16.68015Z`, version `6ac59f61-612e-4ee5-892f-cde4e9f21aa7`, 100% traffic. No later preview deployment. |
| Version bindings | `APP_ENV=preview`. `PREVIEW_DATABASE_ASSERTION=confirmed_non_production`. `AH_RECRUITING_TRANSFER_MODE` is absent. |
| Beta homepage | HTTP 200 in about 5.3s. Static chunk HTTP 200. No production redirect. |
| Beta health | HTTP 200 in about 1.0s. `appMode=preview`. releaseSha is the mainline candidate. |
| workers.dev homepage and health | HTTP 200. Same preview SHA. No redirect to the production host. |
| Sign-in page | HTTP 200 on the beta host. |
| Production deployments | Latest remains `2e3600a1-ad52-40f3-b0d3-b178573049dd` / version `e8bb470e-8508-4d1e-a745-e7f096432f00` / releaseSha `be7e9a5`. |
| www health | HTTP 301 to apex, then HTTP 200 with the production SHA. |
| Pull request | #42 open, mergeable, merge state CLEAN, 9 files, +483/−12. Verify run `37224986132` succeeded. Branch protection API returned 403 on this private repo. |

Hosted Clerk, Recruiting Board, isolation, Graph, and Intelligence results above were taken against this same version. The artifact did not change afterward.

## MAINLINE PREVIEW VALIDATION

PASS

The candidate descends from current main, contains only the reviewed safety delta, does not require a new migration, passed the local gates except the unrelated Windows bash failure, is on origin with a verified bundle, and the exact SHA is the preview release. Hosted auth, board persistence, two-account isolation, Graph, and Intelligence passed. Production still serves `be7e9a5`.

# Merged-main validation — 2026-10-04

PR #42 was merged with a merge commit. Production was not deployed.

## Merge

| Item | Value |
| --- | --- |
| PR | #42, https://github.com/Rexfordd2/athlete-houze/pull/42 |
| Merge method | Merge commit. Not squash and not rebase. |
| Candidate SHA | `5611aade755e79a9d34d1cff5dba4684cc1c638a` |
| Candidate tree SHA | `fb5eab57d606d8268bc04ec339bac05e19d2a23c` |
| Merged main SHA | `13e4a6569e53cae67586374dacc467384ed4d905` |
| Merged main tree SHA | `fb5eab57d606d8268bc04ec339bac05e19d2a23c` |
| Tree equality | Identical. `git diff` between the candidate and merged main reported no file differences. |
| Parents | `51fccdbafc093bee091e7e0925825032946bb63a` and `5611aade755e79a9d34d1cff5dba4684cc1c638a` |
| Ancestry | The prior main SHA and the preview-tested candidate are both ancestors of `origin/main`. |

## Verification

| Item | Value |
| --- | --- |
| GitHub Verify run | `37227825665` |
| URL | https://github.com/Rexfordd2/athlete-houze/actions/runs/37227825665 |
| Event | `workflow_dispatch` |
| Head SHA | `13e4a6569e53cae67586374dacc467384ed4d905` |
| Typecheck, lint, tests, `npm run build` | Each step succeeded. |

Local checks on the same SHA:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | Passed in a detached worktree at the merged SHA. |
| Timeout and rehearsal tests | 2 files, 16 tests passed. |
| `npm run build:sites` | Passed in the primary checkout after one Windows `kill EPERM` retry. Baked `releaseSha` is the merged SHA. |
| `npm run build:sites:preview` | Passed. Baked `releaseSha` is the merged SHA. |
| Worktree OpenNext bundle | Failed once with Windows `EPERM` while linking a `node_modules` junction. The successful builds used the primary checkout's real `node_modules`. |

## Preview

| Item | Value |
| --- | --- |
| Previous version | `6ac59f61-612e-4ee5-892f-cde4e9f21aa7` |
| Previous deployment | `6f858817-6699-4e8f-b800-c823c2919231` |
| New version | `53b104a6-adea-4525-b0f2-2257ee158193` |
| New deployment | `0d821b9a-9489-48ed-9940-442c583aa398` |
| Created | `2026-10-04T20:03:10.090112Z` |
| Traffic | 100% |
| releaseSha | `13e4a6569e53cae67586374dacc467384ed4d905` |
| Worker | `athlete-houze-football-beta-preview` |
| Hosts | `beta.athletehouze.com` and the preview workers.dev host |

An intermediate upload was superseded by the final wrangler publish. The local preview env file was restored to its prior checksum. Transfer mode stayed absent.

## Runtime containment

`APP_ENV=preview`. Database assertion `confirmed_non_production`. `AH_RECRUITING_TRANSFER_MODE` is absent. Hosted preview therefore keeps the 5-second connect timeout, the 6000 ms Graph deadline, and the 8000 ms Intelligence deadline. The 20-second loopback allowance and 28000 ms local deadlines stay unavailable.

## Hosted validation

| Step | Result |
| --- | --- |
| Public smoke | Beta homepage HTTP 200 in about 3.2s. A static chunk returned HTTP 200. workers.dev homepage HTTP 200 with no redirect. Sign-in HTTP 200 on the beta host. Health on both preview hosts returned the merged SHA and `appMode=preview`. |
| Clerk auth | Existing synthetic Account A signed in and reached the dashboard. |
| Recruiting Board | Session prefix `53b7bbd1` rendered Best 25. The saved decision remained 1 source-verified row and 24 needs-review rows. |
| Account B read | Account B received Not found on Account A's board, with actions paused, no schools, and no status controls. |
| Account B Graph | Account B's saved identity was QB / CA. Account A's WR / TX identity was not shown. |
| Account A retention | After signing back in, Account A still had 1 source-verified row and 24 needs-review rows. |
| Graph | Account A page loaded. Identity was WR / TX, class 2027. Sources listed Recruiting Board. No timeout. |
| Intelligence | Account A page loaded. Brief was labeled deterministic and named missing evidence. Next action was Account A's own source confirmation. No timeout. |

## Migrations

| Migration | State |
| --- | --- |
| `0038_unified_operating_system` | Present. Last journal entry. |
| `0039` | Absent |
| `0040` | Absent |
| `0041` | Absent |
| `0042` | Absent |

No migration was executed.

## Production non-impact

| Item | Value |
| --- | --- |
| releaseSha | `be7e9a564eee7528d9e4fa92bcf41297aa8be394` |
| Worker version | `e8bb470e-8508-4d1e-a745-e7f096432f00` |
| Deployment | `2e3600a1-ad52-40f3-b0d3-b178573049dd` |
| Health | Apex and www HTTP 200, `appMode=production`, `ok=true`, `dbReachable=true`, `launchReady=true` |
| Production deploy | No |

## Rollback

NOT REQUIRED

## Reconfirmation on 2026-10-07

The merge commit was already on `origin/main` before this check. It was not merged again. Preview was not republished because the current deployment was still the merged-main release.

| Check | Result |
| --- | --- |
| `origin/main` | `13e4a6569e53cae67586374dacc467384ed4d905` |
| Candidate ancestry | `5611aade` is an ancestor. Trees remain `fb5eab57`. |
| Preview deployment | Still `0d821b9a-9489-48ed-9940-442c583aa398`, version `53b104a6-adea-4525-b0f2-2257ee158193`, 100% traffic. No later preview deployment. |
| Preview health | Beta and workers.dev HTTP 200, `appMode=preview`, releaseSha is the merged main SHA. A single beta probe reported the database unreachable, then three immediate retries on both hosts reported it reachable. |
| Runtime bindings | `APP_ENV=preview`. Database assertion `confirmed_non_production`. Transfer mode absent. |
| Account A | Signed in. Dashboard loaded. Best 25 for session prefix `53b7bbd1` still had 1 source-verified row and 24 needs-review rows. Graph identity was WR / TX, class 2027. Sources listed Recruiting Board. Intelligence brief was labeled deterministic at 2026-10-07 19:48 UTC-7. |
| Account B | Signed in after Account A signed out. Account A's board returned Not found, with actions paused and no status controls. Graph identity was QB / CA. |
| Account A retention | After signing back in, the same board still had 1 source-verified row and 24 needs-review rows. |
| Production | Latest deployment remains `2e3600a1-ad52-40f3-b0d3-b178573049dd`, version `e8bb470e-8508-4d1e-a745-e7f096432f00`, releaseSha `be7e9a5`. Apex and www health stayed HTTP 200. |

## MERGED MAIN VALIDATION

PASS

# Production validation — 2026-10-03

This record is for one controlled production publish of the deployment-environment candidate. It is not a claim that this commit is `e6d42033f49d92b9429a7c7bf84b58afb5d6cf5b` or `b02e2b8320f6358dc5161764b03e28f336b3051a`.

No application source was modified. No migration, seed, schema change, or manual production SQL was run. No production user or athlete data was created.

## Identity

| Item | Value |
| --- | --- |
| Application candidate | `be7e9a564eee7528d9e4fa92bcf41297aa8be394` |
| Durable remote branch | `origin/recovery/validated-preview-be7e9a5` |
| Remote candidate SHA | `be7e9a564eee7528d9e4fa92bcf41297aa8be394` |
| Hosted preview evidence | `f04a12bb2cee261b0c00e92cf3aae671bd4d9678` |
| Hosted preview evidence branch | `origin/recovery/hosted-preview-evidence-be7e9a5` |
| Production Worker | `athlete-houze` |
| Preview Worker | `athlete-houze-football-beta-preview` |
| Deploy worktree | detached `HEAD` at the candidate SHA, clean after the build marker was restored |

## Stage results

| Stage | Result |
| --- | --- |
| Preview evidence preserved on origin | PASS |
| Exact deployment source | PASS |
| Cloudflare account safety | PASS |
| Fresh production snapshot | PASS |
| Production configuration gate | PASS |
| Local-only policy proof | PASS |
| Final regression | PASS |
| Production deploy command | PASS |
| One production publish | PASS |
| Provider identity | PASS |
| Public production smoke | PASS |
| Existing health check | PASS |
| Runtime containment | PASS |
| Minimal non-mutating smoke | PASS |
| Preview non-impact | PASS |
| Bounded post-deploy check | PASS |
| Rollback | NOT REQUIRED |
| Database changes | NONE |
| Production validation | PASS |

## 1. Preview evidence durability

Secret review of `recovery/hosted-preview-evidence-be7e9a5` found no credentials, database URLs, tokens, or cookies. The branch was pushed and the remote resolves to `f04a12bb2cee261b0c00e92cf3aae671bd4d9678`. It was not merged.

## 2. Deployment source

A clean detached worktree was used at `be7e9a564eee7528d9e4fa92bcf41297aa8be394`. `git rev-parse HEAD` and `origin/recovery/validated-preview-be7e9a5` both equal that SHA. The candidate was not merged, rebased, amended, or cherry-picked. Evidence was not added to the application commit.

## 3. Cloudflare account

Wrangler OAuth was already authenticated for the existing account. The production process did not set `CLOUDFLARE_ACCOUNT_ID` or `CLOUDFLARE_API_TOKEN`. The preview env file was not loaded. No remote Cloudflare configuration was edited by hand.

## 4. Fresh production snapshot

Captured from live deployment status immediately before publish. This is the rollback target.

| Item | Value |
| --- | --- |
| Worker | `athlete-houze` |
| `PRODUCTION_ROLLBACK_VERSION` | `bfa7462f-a0e1-48ec-a944-446df80d14b1` |
| Deployment ID | `ab209b06-3b6e-4357-b729-a4b38d51f1cc` |
| Traffic | 100% |
| Created | `2026-09-28T01:17:47.258282Z` |
| releaseSha annotation | `51fccdbafc093bee091e7e0925825032946bb63a` |
| Live health releaseSha | `51fccdbafc093bee091e7e0925825032946bb63a` |
| `athletehouze.com` | `athlete-houze` |
| `www.athletehouze.com` | `athlete-houze` |
| `beta.athletehouze.com` | `athlete-houze-football-beta-preview` |

Preview at the same moment: version `4bc915b8-f946-47ad-86c5-b7708a26c38f`, deployment `a40eb2b5-acd5-4c75-83ec-139b20ca0277`, created `2026-10-03T18:27:08.467805Z`, 100%.

## 5. Production configuration gate

Classified from existing Worker settings. Values of secrets were not printed and were not changed.

| Check | Classification |
| --- | --- |
| `APP_ENV` binding | ABSENT. Established production classification. Live health `appMode=production` before and after publish. |
| `AH_RECRUITING_TRANSFER_MODE` | ABSENT |
| `DATABASE_URL` | existing secret binding |
| `CLERK_SECRET_KEY` | existing secret binding |
| Public Clerk class baked for this build | `pk_live` |
| `SITE_URL` | `https://athletehouze.com` |
| Binding count | 24 before and after |
| Domains and DNS | unchanged |

`keep_vars` remained true in `wrangler.jsonc`. The build process did not receive `DATABASE_URL` or `CLERK_SECRET_KEY`.

## 6. Local-only policy

Proven by importing the candidate helpers with synthetic non-production connection strings. No production database connection was opened.

| Runtime | Connect seconds | Graph deadline | Intelligence deadline | Rehearsal |
| --- | --- | --- | --- | --- |
| `NODE_ENV=production`, `APP_ENV` absent | 5 | 6000 ms | 8000 ms | denied |
| `APP_ENV=production` | 5 | 6000 ms | 8000 ms | denied |
| empty / unknown / staging | 5 | 6000 ms | 8000 ms | denied |
| transfer mode `development` on production runtime | 5 | 6000 ms | 8000 ms | denied |
| positive local loopback control | 20 | 28000 ms | 28000 ms | allowed |

The local control was not deployed. Production and unknown runtimes stay on the hosted allowance.

## 7. Final regression

Run from the exact candidate:

| Check | Result |
| --- | --- |
| Timeout, rehearsal, application-config, middleware, ownership, recruiting-transfer, and preview/env tests | 13 files, 133 tests passed |
| `npx tsc --noEmit` | passed |
| `npm run build:sites` | passed |

The first build attempt stopped while packaging because the worktree `node_modules` junction could not be symlinked on Windows. The junction was replaced with a real copy of the already installed dependencies, and the repository production build was run again. No source file was edited. The release marker was restored and the worktree was clean. The packaged handler contains `be7e9a564eee7528d9e4fa92bcf41297aa8be394`.

## 8. Deploy command

```text
npm run deploy:sites
```

That script is `tsx scripts/deploy-sites.ts`. It publishes with the default `wrangler.jsonc` for Worker `athlete-houze` and annotates `--message=releaseSha:<HEAD>` and `--tag=git-<HEAD>`. It does not use `wrangler.preview.jsonc` and does not target `athlete-houze-football-beta-preview`.

## 9. Production deployment

One publish finished with exit code 0.

| Item | Value |
| --- | --- |
| Candidate SHA | `be7e9a564eee7528d9e4fa92bcf41297aa8be394` |
| Worker version | `e8bb470e-8508-4d1e-a745-e7f096432f00` |
| Deployment ID | `2e3600a1-ad52-40f3-b0d3-b178573049dd` |
| Created | `2026-10-03T19:39:03.698181Z` |
| Traffic | 100% |
| Annotation | `releaseSha:be7e9a564eee7528d9e4fa92bcf41297aa8be394` |
| Triggers | `athletehouze.com`, `www.athletehouze.com`, production workers.dev |

Startup time reported by Wrangler was 18 ms. No second production version was left in front of this one.

## 10. Provider identity

| Check | Result |
| --- | --- |
| Worker `athlete-houze` version | `e8bb470e-8508-4d1e-a745-e7f096432f00` |
| Apex and www service | `athlete-houze` |
| beta service | `athlete-houze-football-beta-preview` |
| Preview version | `4bc915b8-f946-47ad-86c5-b7708a26c38f` |
| Preview deployment | `a40eb2b5-acd5-4c75-83ec-139b20ca0277` |

## 11. Public smoke

Checked without signing in and without creating data.

| Check | Result | Evidence |
| --- | --- | --- |
| `https://athletehouze.com/api/healthz` | PASS | HTTP 200, `releaseSha=be7e9a564eee7528d9e4fa92bcf41297aa8be394`, `appMode=production` |
| `https://www.athletehouze.com/api/healthz` | PASS | HTTP 301 to the apex health URL, then HTTP 200 with the same production SHA. Not a beta redirect. |
| `https://athletehouze.com/` | PASS | HTTP 200, HTML rendered, no beta host, no application-error text |
| `https://www.athletehouze.com/` | PASS | HTTP 301 to `https://athletehouze.com/` |
| `https://athletehouze.com/sign-in` | PASS | HTTP 200, live publishable key class present, test key class absent |
| `https://athletehouze.com/favicon.svg` | PASS | HTTP 200, `image/svg+xml` |
| Production workers.dev `/api/healthz` | PASS | HTTP 200, same production SHA and `appMode=production` |

A second immediate pass of apex health, the www redirect, and the public shell stayed HTTP 200 after following redirects. No persistent 5xx and no startup exception was observed. Cloudflare logs were not exported.

## 12. Health

`GET /api/healthz` on the apex, repeated after the www redirect:

| Field | Value |
| --- | --- |
| HTTP | 200 |
| `ok` | true |
| `status` | healthy |
| `appMode` | production |
| `releaseSha` | `be7e9a564eee7528d9e4fa92bcf41297aa8be394` |
| `dbConfigured` | true |
| `dbReachable` | true |
| `authenticatedWorkflowReady` | true |
| `launchReady` | true |
| `launchBlockers` | none |

## 13. Runtime containment

| Check | Result |
| --- | --- |
| `APP_ENV` | production classification. Binding remains absent. Health `appMode=production`. |
| Database | existing hosted production secret. `dbReachable=true`. |
| Connect timeout | hosted 5 seconds. The 20 second loopback allowance is not selected. |
| Graph deadline | caller deadline 6000 ms. 28000 ms is not selected. |
| Intelligence deadline | caller deadline 8000 ms. 28000 ms is not selected. |
| Transfer rehearsal | ABSENT on the Worker and denied by the candidate policy. Rehearsal was not enabled. |

## 14. Preview non-impact

| Item | Before | After |
| --- | --- | --- |
| Preview version | `4bc915b8-f946-47ad-86c5-b7708a26c38f` | unchanged |
| Preview deployment | `a40eb2b5-acd5-4c75-83ec-139b20ca0277` | unchanged |
| beta `/api/healthz` | `releaseSha=be7e9a564eee7528d9e4fa92bcf41297aa8be394`, `appMode=preview`, HTTP 200 | unchanged |
| Preview workers.dev `/api/healthz` | same preview SHA, HTTP 200 | unchanged |
| Preview transfer mode | ABSENT | ABSENT |

Preview `launchReady` remains false with blocker `authenticated_workflow_not_ready`. That is the existing preview classification and was not changed by this production publish.

## 15. Rollback

NOT REQUIRED.

Rollback target, if a later failure needs it: `bfa7462f-a0e1-48ec-a944-446df80d14b1` on Worker `athlete-houze` only.

## Database

No migration or SQL was run. Health reports the existing production database reachable.

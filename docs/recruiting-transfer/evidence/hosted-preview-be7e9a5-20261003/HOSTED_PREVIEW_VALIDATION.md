# Hosted preview validation — 2026-10-03

This record is for the new deployment-environment candidate. It is not a claim that this commit is `e6d42033f49d92b9429a7c7bf84b58afb5d6cf5b` or `b02e2b8320f6358dc5161764b03e28f336b3051a`.

## Identity

| Item | Value |
| --- | --- |
| Application candidate | `be7e9a564eee7528d9e4fa92bcf41297aa8be394` |
| Local recovery branch | `recovery/validated-preview-be7e9a5` |
| Remote recovery branch | `origin/recovery/validated-preview-be7e9a5` |
| Remote SHA | `be7e9a564eee7528d9e4fa92bcf41297aa8be394` |
| Exact remote match | PASS |
| Validated bundle | `C:\opt\cursor\artifacts\athlete-houze-preview-be7e9a5-validated.bundle` |
| Bundle SHA-256 | `8c2c83a31b29d7a04027cef6af199f02fda61c31f2d5f17cad7f203cfd942494` |
| Prior local evidence | `0696e46b8394d9364bb1d15b70c79cdb6cd0533e` |
| Origin | `https://github.com/Rexfordd2/athlete-houze.git` |

The recovery push did not merge to `main` and did not push tags or other branches.

## Pre-deploy preview snapshot

Captured from the live Cloudflare deployment status before publish.

| Item | Value |
| --- | --- |
| Worker | `athlete-houze-football-beta-preview` |
| Rollback version | `bfac652d-0b19-4b72-99c0-891805c00f63` |
| Deployment ID | `4217f383-5ea1-4f00-8a0a-a7dd727fab62` |
| Traffic | 100% |
| Created | `2026-09-14T21:36:02.317484Z` |
| APP_ENV | `preview` |
| `AH_RECRUITING_TRANSFER_MODE` | ABSENT |
| Preview database assertion | `confirmed_non_production` |
| Prior healthz releaseSha | `bf50ef65ea8138f732d004623620f50388cbf522` |
| beta.athletehouze.com | mapped to the preview Worker |
| workers.dev | enabled |

## Pre-deploy production snapshot

Read-only. No production sign-in and no production data query.

| Item | Value |
| --- | --- |
| Worker | `athlete-houze` |
| Version | `bfa7462f-a0e1-48ec-a944-446df80d14b1` |
| Deployment ID | `ab209b06-3b6e-4357-b729-a4b38d51f1cc` |
| Created | `2026-09-28T01:17:47.258282Z` |
| releaseSha | `51fccdbafc093bee091e7e0925825032946bb63a` |
| athletehouze.com | `athlete-houze` |
| www.athletehouze.com | `athlete-houze` |

## Local gate before publish

Run on the exact candidate checkout.

| Gate | Result |
| --- | --- |
| Timeout, deadline, rehearsal, application-config, middleware, ownership, recruiting-transfer, preview-env | 13 files, 133 tests passed |
| `npx tsc --noEmit` | passed |
| `npm run build:sites:preview` | passed; baked releaseSha `be7e9a564eee7528d9e4fa92bcf41297aa8be394` |
| `npm run predeploy:preview` | 29 pass, 0 fail |
| Working tree at publish | clean |
| HEAD matched `origin/recovery/validated-preview-be7e9a5` | yes |

No application source was changed during the publish.

## Deployment

| Item | Value |
| --- | --- |
| Command | `npm run deploy:sites:preview` |
| Config | `wrangler.preview.jsonc` |
| Worker | `athlete-houze-football-beta-preview` |
| Published at | `2026-10-03T18:27:08.467805Z` |
| Current version | `4bc915b8-f946-47ad-86c5-b7708a26c38f` |
| Deployment ID | `a40eb2b5-acd5-4c75-83ec-139b20ca0277` |
| Traffic | 100% |
| healthz releaseSha | `be7e9a564eee7528d9e4fa92bcf41297aa8be394` |

The OpenNext helper uploaded an intermediate preview version, `eedaede0-3369-467d-8475-ac2d15f196b2`, and the repository's follow-up `wrangler deploy --keep-vars` then published the current version. Traffic is 100% on `4bc915b8-f946-47ad-86c5-b7708a26c38f`. Rollback, if needed, is the pre-deploy version `bfac652d-0b19-4b72-99c0-891805c00f63`, not the intermediate upload.

`AH_RECRUITING_TRANSFER_MODE` remained absent. Remote preview variables were not given new values. The publish kept the existing non-production database assertion.

## Public smoke

| Host | HTTP | Approximate time | releaseSha | Notes |
| --- | --- | --- | --- | --- |
| `https://beta.athletehouze.com/` | 200 | 1.8s | candidate, via healthz | Title rendered. `pk_test_` present. `pk_live_` absent. No production redirect. |
| `https://beta.athletehouze.com/sign-in` | 200 | 0.1s | — | Sign-in page rendered. |
| `https://beta.athletehouze.com/api/healthz` | 200 | 4.9s | `be7e9a564eee7528d9e4fa92bcf41297aa8be394` | `appMode=preview` |
| preview workers.dev `/` | 200 | 0.7s | candidate, via healthz | Same title. `pk_test_` present. |
| preview workers.dev `/api/healthz` | 200 | 1.5s | `be7e9a564eee7528d9e4fa92bcf41297aa8be394` | `appMode=preview` |

## Runtime safety

| Check | Result |
| --- | --- |
| APP_ENV | `preview` |
| Database class | hosted secret, assertion `confirmed_non_production`, not the production fingerprint |
| Connect timeout selected by this SHA | 5 seconds |
| Graph normal deadline | 6000 ms |
| Intelligence normal deadline | 8000 ms |
| Local loopback extension | not selected; preview is a hosted runtime |
| Transfer rehearsal | denied; mode absent |
| Rollback | NOT REQUIRED |

The numeric deadlines are the policy compiled into this candidate for `APP_ENV=preview`. The Worker does not expose a public deadline debug field. Hosted preview cannot receive the local 20 second / 28000 ms allowance.

## Synthetic Clerk journey

Two new Clerk test users were created. Identifiers below are prefixes only.

| Step | Result | Evidence |
| --- | --- | --- |
| Account A sign-in | PASS | Ticket sign-in on beta. Subject prefix `user_3KCCXaw`. Landed in the authenticated app. |
| Internal user and athlete | PASS | Setup created an adult football profile. Dashboard showed athlete "Athlete", stage "Getting started". |
| Recruiting Board | PASS | Synthetic college / WR / 2027 / Division III / one state intake. Best 25 board rendered. No email was sent. |
| Save and reload decision | PASS | One target status changed to source verified. After reload: 1 source verified, 24 needs review. Session prefix `e92005a1`. |
| Dashboard refresh | PASS | Authenticated home remained available for the same subject. |
| Graph | PASS | HTTP 200. Document about 641 ms. Profile rendered athlete, class year 2027, football, adult. Sources named Recruiting Board as session-only. No sign-in redirect and no timeout error. |
| Intelligence | PASS | HTTP 200. Document about 1.2 s. Brief "Generated 10/3/2026, 6:34:16 PM via deterministic". No paid-provider call was made for this check. No timeout error. |

## Two-account browser isolation

Account B used a separate Chrome profile, not Account A's browser session.

| Check | Result |
| --- | --- |
| Account B sign-in | PASS. Subject prefix `user_3KCCXb8`. |
| Read Account A board API | HTTP 404. Response did not contain the saved decision or the session prefix. |
| Mutate Account A target status | HTTP 404. Response did not contain the saved decision. |
| Account B board page | Not-found behavior. Best 25 content and "Source verified" were absent. |
| Account A after the attempt | Still `user_3KCCXaw`. Board still 1 source verified and 24 needs review. |

## Production non-impact

Re-read after preview validation. Production version, deployment ID, releaseSha, and apex/www Worker attachment were unchanged. Preview beta stayed on the preview Worker.

## Boundaries

- No production deploy.
- No production database query or mutation.
- No production Clerk key was used.
- No DNS change.
- No Cloudflare variable was introduced or retargeted.
- No recruiting email.
- No public profile or share publication.
- Transfer mode was not enabled.
- Evidence was not pushed.

## Result

HOSTED PREVIEW VALIDATION = PASS

Rollback = NOT REQUIRED

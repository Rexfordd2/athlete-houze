# Production completion status

**Prompt:** 6 — review deployed releases, recheck the integrated journey, keep unfinished integrations separate, prepare the owner-led pilot  
**Date:** 2026-09-10  
**Branch:** `cursor/prompt-6-system-validation-4b36`  
**This document never contains credentials, emails, tokens, Clerk subjects, or private athlete data.**

Broad visual redesign: **deferred**. No customer UI redesign in this prompt.

---

## Prompt 6 verdict

Core readiness is reported **separately** from GameSpeed and Ledger. Unfinished integrations do not change the core row.

| Gate | Status |
| --- | --- |
| Core functionality | **FAIL** |
| Privacy / ownership | **PASS** (contract/unit) / **NOT RUN** (live parent/coach/cross-account on this SHA) |
| GameSpeed | **FAIL** (not Connected; no consented binding + persisted round on production) |
| Ledger | **FAIL** (not Connected; no consented production enrollment + persisted delivery) |
| Deployment automation | **BLOCKED** (GitHub Environment Production secrets still owner-only; Prompt 5) |
| Beta preservation | **PASS** |
| Athlete pilot | **NOT RUN** |

Overall: **not ready** for independent athlete use or for calling GameSpeed/Ledger live. Public Opportunity Scan and the labeled event fallback remain available.

### Why core functionality is FAIL

Required journey: Sign-in → clear next action → accurate Graph facts → school-specific Intelligence → durable Studio draft → approved coach Passport.

Prompt 6 re-ran a **read-only** production probe against the live Worker (User A ticket path, no writes):

| Check | Result |
| --- | --- |
| `GET https://athletehouze.com/api/auth/check` | 200, `authenticated: true` |
| `GET https://athletehouze.com/api/athlete-context` | **401** |
| `/dashboard` URL after sign-in | stayed on `/dashboard` (Sign in link count 0) |
| `[data-active-athlete]` | **0** |
| `[data-next-step-id]` | **0** |

Studio, Graph, Intelligence, Passport, parent/coach, and mobile/desktop walkthroughs were **not** continued once the athlete shell failed. Prompt 2 recorded the same 401 vs auth/check split on SHA `4b0a1f0`. Live production is now `20ccc52`, which does **not** contain that Prompt 2 commit, and the split is still present.

Unit tests on `main` still pass for next-action precedence, Studio claim-ledger honesty, nav, session demonstration labels, and GameSpeed **Disabled** without credentials (87 tests in that slice). Those are not a substitute for the production journey.

---

## Current environment (verified this prompt)

| Surface | Host | `appMode` | `releaseSha` | `launchReady` |
| --- | --- | --- | --- | --- |
| Production | https://athletehouze.com | `production` | `20ccc52e29421a14d5a1507e213f71a46f06e486` | `true` |
| Production www | `www.athletehouze.com` | apex alias | same Worker | — |
| Beta (frozen) | https://beta.athletehouze.com | `preview` | `f68801d5e40da527fbd9ab1262db9d6078a30627` | `false` |
| Preview Worker | `athlete-houze-football-beta-preview.athlete-houze.workers.dev` | `preview` | `f68801d5e40da527fbd9ab1262db9d6078a30627` | `false` |

| Deploy field | Value |
| --- | --- |
| Production Worker | `athlete-houze` only |
| 100% version ID | `27801bcb-d111-48b8-9113-30a55f01a19e` tagged `git-20ccc52…` |
| Git `origin/main` | `c081b03d320777ed34c265ef73ea831c5f464269` — **not** the live SHA |
| Live SHA lineage | Prompt 4 Wrangler deploy of PR #17 commit `20ccc52` (NIL Roster enrollment code). Not merged to `main`. |
| GameSpeed PR #16 | Open (`8351f0a`). Pairing routes **404** on production. |
| GitHub production workflow | Still blocked on Environment secrets (PR #18). No GitHub deploy in this prompt. |
| This agent `DATABASE_URL` | Non-production (fingerprint mismatch; `PREVIEW_DATABASE_ASSERTION=confirmed_non_production`). No migrate. |
| Beta / preview | Not deployed, not signed into, not written |

Public production routes (browser UA): `/` `/opportunity-scan` `/proof-sprint` `/football` `/experience` `/portfolio-preview` `/founding-athlete` `/recruiting-board` `/investors` `/sign-in` HTTP 200. `/dashboard` HTTP 307 (auth). Proof Sprint checkout attribute `manual`. Stripe checkout URL absent. `POST /api/app-reports` without signature → 401 `AUTH_MISSING`.

---

## Accumulated prompt record (1–5)

Summaries only. Details remain on the listed PRs.

| Prompt | PR | What was proven | Residual |
| --- | --- | --- | --- |
| 1 | #15 branch (status in that PR) | Synthetic Users A/B/C ticket sign-in on production; Clerk Worker secret aligned to the baked publishable key | Journeys not run |
| 2 | #15 | Ticket + `/api/auth/check` PASS. Athlete badge **FAIL** (`athlete-context` 401). Studio/Graph/Passport **NOT RUN**. Deployed `4b0a1f0` at the time | Later overwritten by Prompt 4 Wrangler SHA |
| 3 | #16 | Houze GameSpeed pairing + private evidence **in the PR**. Verify CI success. **Not Connected.** GameSpeed sender push 403 | Secrets, migration `0033_gamespeed_source_connections`, live round |
| 4 | #17 | Consented Ledger enrollment code; Wrangler production SHA `20ccc52`; canary path preserved. **Not Connected.** `POST …/nil-roster/complete-link` 401 without HMAC | Migration `0033_athlete_source_connections` not proven on production Neon; Ledger sender patch not on `nil-biz-matcher` origin |
| 5 | #18 | GitHub Environment Production still missing Cloudflare + Clerk publishable values from this integration (403). No new GitHub deploy. Beta still `f68801d` | Owner must set Environment secrets; do not dispatch `c081b03` over live `20ccc52` |

### SHA ancestry that matters

- `4b0a1f0` (Prompt 2) is **not** an ancestor of live `20ccc52`
- `c081b03` (`main` / Prompt 1 functional release) **is** an ancestor of `20ccc52`
- GameSpeed `8351f0a` is **not** an ancestor of `20ccc52`
- Both PR #16 and PR #17 introduce a **different** `0033_*.sql`. They must be reconciled before either merge. Not done here.

---

## GameSpeed (separate from core)

**Connected requires:** scoped ingest credentials, a consented account binding, and a persisted owned `gamespeed.round.completed` on that athlete. Code on a branch, opening the GameSpeed building, or a claimed `athleteId` is not enough.

| Evidence | Result |
| --- | --- |
| Live contract `sourceApps` includes `gamespeed` | Yes (`/api/integrations/contract`) |
| Live pairing routes `/api/integrations/gamespeed/*` | **404** |
| `APP_REPORT_TOKEN_GAMESPEED` in this agent | Absent |
| Main-tree connectivity without credentials | **Disabled** (unit) |
| Consented binding + saved round on production | **Not observed** |

Verdict: **FAIL** for Connected. Optional. Does not change the core row except that core must not advertise GameSpeed as live.

---

## Ledger (separate from core)

**Connected requires:** production pairing of a real owned Ledger user, migration objects actually applied, and a persisted production `nil.opportunity.updated` (or equivalent) that is not canary-only.

| Evidence | Result |
| --- | --- |
| Live Worker contains NIL Roster connect/status routes | Yes (GET status 400 without session; complete-link POST 401 `AUTH_MISSING`) |
| Canary-only Connected | Forbidden by `20ccc52` connectivity rules (code review of that SHA) |
| Migration `0033` applied on production Neon | **UNVERIFIED** (no production `DATABASE_URL` in this agent) |
| Consented owned Ledger account + persisted delivery | **Not observed** |
| Ledger production origin vs beta | Prompt 4: use `athlete-ledger`, never `athlete-ledger-beta` |

Verdict: **FAIL** for Connected. Optional. Keep canary checks. Do not treat Worker code presence as enrollment.

---

## Privacy / ownership

| Check | Status |
| --- | --- |
| Draft-only / no auto-send / no live Stripe | **PASS** on live public pages this prompt |
| Ingest fail-closed without signature | **PASS** (`AUTH_MISSING`) |
| Claimed athleteId is not ownership (GameSpeed/Ledger PRs) | Present in those PRs; GameSpeed routes not live |
| Cross-athlete denial + parent review on this SHA | **NOT RUN** (dashboard context 401) |
| Youth parent-review of outreach | **NOT RUN** |

Do not read the core FAIL as a privacy regression. The athlete shell never opened, so live isolation was not re-exercised.

---

## Beta preservation

`beta.athletehouze.com` and the preview Worker remain `f68801d` / `appMode=preview` / `launchReady=false` / `authenticatedWorkflowReady=false`. This prompt did not run `deploy:sites:preview`, did not sign into beta, and did not write beta data.

**PASS.**

---

## Deployment automation

GitHub Environment Production still cannot be written from this integration (Prompt 5). Historical Actions run `34437900072` was not rerun. No `workflow_dispatch`. No Wrangler substitute deploy in this prompt.

Live production continues to be the Prompt 4 Wrangler SHA, which is **not** on `main`. GitHub Deploy Athlete Houze production cannot currently republish that SHA.

**BLOCKED.**

---

## Athlete pilot

Prepared, not executed:

- [Owner-led pilot](ops/owner-led-athlete-pilot/README.md) — three consenting athletes, four independent tasks, parent/support where appropriate
- [Feedback worksheet](ops/owner-led-athlete-pilot/feedback-worksheet.md) — clarity, confidence, confusing/discouraging steps
- [Synthetic demonstration account](ops/synthetic-demonstration-account.md)
- [Event fallback](ops/sept12-event-fallback.md)

No participants were contacted. No worksheet rows were fabricated. Athlete validation is **NOT RUN**.

---

## Remaining owner actions

1. Fix production `/api/athlete-context` 401 while `/api/auth/check` is 200, then re-run the full mobile and desktop journey on https://athletehouze.com. Do not call core PASS until next action, Graph, Intelligence, Studio, and coach Passport are observed.
2. Put the intended production SHA on `main` **before** GitHub deploy. Do not dispatch `c081b03` over live `20ccc52` until Ledger (and any wanted Prompt 2 auth fix) is merged or an explicit rollback is chosen.
3. Set GitHub Environment Production `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (Prompt 5). Then use **Deploy Athlete Houze production** from the reconciled `main`.
4. Reconcile duplicate migration `0033` (GameSpeed vs Ledger filenames) before merging PR #16 and #17.
5. GameSpeed Connected only after scoped secrets, applied migration, consented binding, and a real saved round. Ledger Connected only after applied `0033`, Ledger production enrollment (not beta), consented pairing, and a persisted production delivery.
6. Run the three-athlete owner-led pilot only after core PASS. Fill worksheets from observations.
7. Event day: use the labeled fallback if core is still FAIL. Do not demo beta. Do not claim Connected integrations.

---

## Rollback

This prompt does not deploy. Revert this branch to drop the docs/helpers.

Production Worker rollback (do not destroy data): restore a prior `athlete-houze` version with Wrangler versions/rollback.

| Version ID | `releaseSha` | When it was 100% |
| --- | --- | --- |
| `27801bcb-d111-48b8-9113-30a55f01a19e` | `20ccc52…` | Current (Prompt 4) |
| `f012aea5-7e9a-4087-b828-eb659fa2adba` | `4b0a1f0…` | Prompt 2 |
| `c85440b7-402b-4530-a7f1-d958cf38a0bb` | `c081b03…` | Prompt 1 / `main` |
| `32449c2c-f9a9-4e2e-81d7-d4ec33af151a` | `cec9d1e…` | After PR #12 |
| `a9aa4411-833d-467b-8cb2-d76cfed6e571` | `ba4ab5d…` | Pre-Sept 12 candidate |

Beta freeze rollback is “do nothing”: leave `athlete-houze-football-beta-preview` at `f68801d`.

---

## Explicitly not done

- No production or beta Wrangler deploy
- No production database migration
- No GameSpeed or Ledger Connected claim
- No participant contact and no fabricated pilot answers
- No broad visual redesign
- No live Stripe, no automated outreach
- No secret values recorded

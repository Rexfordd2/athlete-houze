# Production completion status

**Recorded:** 2026-09-10T19:15:00Z  
**Re-verified:** 2026-09-10T19:55:00Z (same ticket session: auth/check 200, athlete-context 200 READY, shell open)  
**Tested Worker SHA:** `84ec8f110a2c5c4665fbf2867c780f112bacfddc`  
**Core acceptance:** **FAIL**

This file is the canonical core-recovery record. Sibling-branch PASS labels are not reused. `launchReady=true` is a configuration check only and is not evidence that authenticated journeys passed.

GameSpeed and Ledger stay **not Connected**. Human pilot stays **NOT RUN**.

---

## Release identity

| Surface | Value |
| --- | --- |
| `origin/main` | `84ec8f110a2c5c4665fbf2867c780f112bacfddc` |
| Live `GET https://athletehouze.com/api/healthz` `releaseSha` | `84ec8f110a2c5c4665fbf2867c780f112bacfddc` (matches main) |
| Live `appMode` | `production` |
| Live `dbReachable` | `true` |
| Live `launchReady` | `true` (config only) |
| Live `authenticatedWorkflowReady` | `true` (config only) |
| Code deploy Worker version | `3508d1de-ca04-4e4f-bee8-f5e0eac4aaef` (`releaseSha:84ec8f1…`) |
| Current 100% version | `6dce6a0b-f2fb-467e-b14c-7c3a0ce1b89a` (Secret Change after engine URL/token refresh; same baked SHA) |
| Prior code rollback target | `27801bcb-d111-48b9-9113-30a55f01a19e` (`20ccc52`) |
| Beta `https://beta.athletehouze.com` | **frozen** `f68801d5e40da527fbd9ab1262db9d6078a30627`, `appMode=preview`, `launchReady=false` |
| Production path used | `npm run build:sites` then `npm run deploy:sites` (Wrangler). GitHub Production Environment secrets remain 403; that workflow was not raced. |
| Follow-up e2e/docs SHA | `cursor/core-recovery-4b36` (not a new Worker binary) |

Beta was not deployed, signed into, or written.

---

## Inclusion table (live, main, PRs #15–#19)

| Source | Disposition |
| --- | --- |
| Live `20ccc52` | Recovery base. Preserved Ledger-out-of-typecheck and beta-host rejection. |
| PR #15 (`4b0a1f0`) athlete-context `auth.protect()` removal | Cherry-picked. Necessary, not sufficient — that PR still reported live 401. |
| Auth runtime repair | `ee7213e` + `84ec8f1` on main and live. |
| PR #16 / #17 duplicate journal index 33 | One canonical tag in source: `0033_athlete_source_connections`. DDL equivalent. **Not applied** to beta or production as part of this recovery. Connector config was not made a prerequisite for the auth hotfix. |
| PR #18 GitHub Environment repair | Not merged. Owner `CLOUDFLARE_ACCOUNT_ID` 403 remains. Wrangler path used instead. |
| PR #19 Prompt 6 | Not merged. Prompt 6 was not restarted. |
| Old `c081b03` main | Not dispatched over live. |

---

## Root cause (auth split)

Same synthetic ticket session: `/api/auth/check` returned **200** while `/api/athlete-context` returned **401** `SIGNED_OUT`.

1. **Error masking.** `getOrCreateAuthenticatedUser` treated insert failure + empty retry as `AuthenticationRequiredError`. `resolveActiveAthleteContext` mapped that to signed-out / 401. `/api/auth/check` only calls Clerk `auth()` and never touches the database.
2. **Workers runtime.** `isCloudflareWorkersRuntime()` required `CLOUDFLARE_WORKERS` / `NEXT_RUNTIME=edge`, which OpenNext `nodejs_compat` often leaves unset. `currentUser()` still ran. Combined with `users.email` UNIQUE and placeholder emails, insert unique-failed and was masked as signed-out.
3. **Middleware.** Live `20ccc52` still had `auth.protect()` on `/api/athlete-context`. Removing it (PR #15) was required so the route could return a controlled body, but it did not fix provisioning.

**Repair (deployed on `84ec8f1`):** `InternalUserProvisioningError` / `AuthRuntimeError`; skip Clerk profile fetch when Workers **or** `WebSocketPair` exists; unique-violation recovery; never map DB failure to `AuthenticationRequiredError`. Genuine missing session remains `SIGNED_OUT`. Ownership, consent, and no-store behavior are unchanged.

**Live proof:** ticket session → `/api/auth/check` 200 and `/api/athlete-context` 200 `READY`; badge **Preview Athlete Reed**; Sign out; next-step card.

---

## Core journey results against `84ec8f1`

| Journey | Result | Evidence |
| --- | --- | --- |
| Athlete shell / next action (desktop + mobile) | **PASS** | Home shows Preview Athlete Reed, Sign out, and a real next-step card (`Confirm your first source page`). |
| Graph save + reload | **PASS** | Height **70 in**, source Reported by athlete, visible after reload. |
| Intelligence page | **PASS** (honest empty sources) | Page loads. Vanta / NILRoster / GameSpeed remain Not Connected. Next action matches Home. |
| Two college-specific Studio fit briefs | **PASS** | Production completion Studio test created two different school drafts, asserted distinct `targetContext.schoolName` / fit briefs, 409 stale-token conflict, copy-is-not-send, AI 503 + manual save, parent read vs write, uninvited coach 404, return-visit persistence. Failed only after that, on Passport publish. |
| Studio drafts / conflict / copy ≠ send / AI recovery | **PASS** | Same Studio test. |
| Parent/coach permissions | **PASS** | Parent invited can read board (200); cannot author messages (404). Uninvited coach messages 404. Coach `/dashboard/passport` shows **Preview Coach Hayes**, not Reed. Coach `POST /api/passport/publish` and `share-link` for Reed's passport return **404**. Athlete cannot self-approve. |
| Parent Passport approval | **PASS** | Parent Approve → “Approval complete”; sharing tab shows **Reviewed**. `passport.status` stays `pending_review` until publish (expected). |
| Approved coach Passport share + revoke | **FAIL** | Publish returns redacted “Publish passport failed”. Live readiness **18** vs publish threshold **60** (earlier capture was 12). Proof cards exist. Share links require `status=published`. Threshold was not lowered. |
| Cross-athlete denial | **PASS** | See coach 404s and own-athlete heading above. |
| Planning completion ≠ logged workout | **PASS** | Autopilot copy does not claim a logged workout or auto-email. |
| GameSpeed / Ledger | **not Connected** | Intelligence: “Sources not connected”. |
| Human pilot | **NOT RUN** | No participant observations. |

Playwright against `https://athletehouze.com` on 2026-09-10:

- `e2e/recovery-auth-split.spec.ts` — **passed** (15s). Same ticket session: auth/check 200 authenticated, athlete-context 200 `READY`/`ready`.
- `e2e/production-completion.spec.ts` — both journey tests failed only on unpublished Passport after mobile and Studio paths ran.

---

## Why Passport publish failed

`publishAthletePassport` requires proof cards **and** `readinessScore >= 60`. The fixture draft after parent approval showed:

- Readiness **18** (Profile 20, Performance 72, Content 0, Recruiting 0, Sponsor 0, Review 0)
- Missing: performance assessment, content asset, recruiting targets on the Graph (board colleges are not Graph targets), sponsor data, recovery log, weekly review
- Momentum proof cards **present** (sponsor / recruiting / performance)

Production redacts the threshold error to “Publish passport failed”. Captured from the preview tab, not guessed. Filling Graph height and completing Setup does not reach 60. Lowering the threshold or seeding fictional assessments would be a fake PASS.

---

## 0033 migrations

Canonical source tag: `0033_athlete_source_connections`. PRs #16 and #17 were DDL-equivalent under different filenames. Recovery did **not** apply 0033 to beta or production. Local `DATABASE_URL` is non-production. Connector enrollment remains a later gate.

---

## Rollback

- Worker: roll back to version `27801bcb-d111-48b9-9113-30a55f01a19e` (`20ccc52`) restores the 401 split.
- Do not dispatch `c081b03` over live.
- Do not deploy beta.
- E2e/docs on `cursor/core-recovery-4b36` do not change the live binary.

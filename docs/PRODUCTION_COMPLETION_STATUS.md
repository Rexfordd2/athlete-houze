# Passport production completion status

Canonical record for the Passport publication candidate on athletehouze.com.
This is not a claim that software tests proved athlete confidence, motivation,
or recruiting outcomes.

Verification time (UTC): `2026-09-10T23:13:54Z`

Classification: **PASS** = executed and succeeded. **FAIL** = executed and
failed. **NOT RUN** = not executed this pass.

## Release identity

| Item | Value |
| --- | --- |
| Live product / Worker-baked SHA | `f1a8b4029ca2ac5155d10de84e84644e4f75ce8a` |
| `origin/main` after this record | docs/e2e HEAD (ancestor of live SHA `f1a8b40`; no runtime/build files after it) |
| Production Worker | `athlete-houze` version `a10b39bb-52e8-465f-ba03-c8a196e3c731` |
| Immediate previous Worker | `b97ddf36-d8f1-4a4f-89b1-fb24450b684e` (`a1c7833`) |
| Prior Worker | `ff5b2e62-13a4-4457-ad89-6f55758f4304` (`794c620`) |
| Rollback (auth-repaired baseline) | `3508d1de-ca04-4e4f-bee8-f5e0eac4aaef` (`84ec8f1`) |
| Secret-change Worker (keep secrets) | `6dce6a0b-f2fb-467e-b14c-7c3a0ce1b89a` |
| Live origin | https://athletehouze.com |
| Deploy path | `npm run build:sites` then `npm run deploy:sites` (Wrangler). Not GitHub Production workflow. Not Vercel. Product SHA `f1a8b40` was deployed before this live suite. Later commits are e2e/docs only. |
| Viewports in the live journey | 1280×720 desktop and 390×844 mobile |
| Sessions | Clerk ticket synthetic athlete / parent / coach; signed-out public share contexts |

`launchReady: true` on `/api/healthz` is **not** journey proof. The core gate
is the production Playwright journey below.

Docs/e2e HEAD after `f1a8b40` does not change runtime or the production build.
Do not treat that later SHA as the Worker-baked identity.

## Root cause (review boundary)

`promoteOwnedProofCardsForShare()` set `approvalStatus=approved` and
`visibility=private_share` on every card owned by the athlete with
`passportId = this passport OR passportId IS NULL`. It did not filter
rejection, review scope, or post-approval edits. `getPassportByShareToken()`
then served those newly approved/shareable rows.

That defect was on the deployed candidate (`a1c7833`), not on old `main`
(`84ec8f1`). Actual exposure of real athlete proof was **not** established
from this environment (see Data).

## Corrected approval / publication behavior

- Approval writes `metadata.approvedShareScope` (card ids + content
  fingerprints of reviewable cards: owned, linked to this passport, not
  rejected, not `excludedFromShare`).
- Publish promotes **only** snapshot cards whose fingerprint still matches,
  via `inArray(id)` + `ne(approvalStatus, "rejected")`. Unlinked
  (`passportId IS NULL`) rows are not blanket-linked or approved.
- Missing snapshot ⇒ promote nothing. Newly added or edited cards stay
  private until re-review. `reviewScopeStale` / “Re-approve new evidence”
  does not auto-share.
- Shared HTML uses `proofCardsForPublicShare()`: approved + share-safe and
  in-snapshot when a snapshot exists. Edited live fields are replaced by
  snapshot fields so the coach view does not silently change.
- If promotion throws after the passport is marked published, publication is
  reverted (compensating update; Neon HTTP has no transactions).

Threshold remains `DEFAULT_PUBLISH_READINESS_THRESHOLD = 60`. Internal-user
auth repair, ownership/consent, supported input wiring, and durable manual
drafts are preserved.

## Gates

| Gate | Result | Evidence |
| --- | --- | --- |
| Core eligible journey (refresh draft → Approve → Publish → signed-out coach view → Studio insert → revoke) | **PASS** | `e2e/production-completion.spec.ts` against https://athletehouze.com on live SHA `f1a8b40`; 2.3m. Transitions were mandatory; leftover approved/published state is a failure. |
| Clerk setup | **PASS** | same spec, separate test (122ms) |
| `/api/auth/check` 200 | **PASS** | same eligible journey |
| `/api/athlete-context` 200 `READY` | **PASS** | same |
| GameSpeed / Ledger labeled not Connected | **PASS** | Intelligence tab in the eligible journey |
| Threshold remains 60 | **PASS** | `DEFAULT_PUBLISH_READINESS_THRESHOLD`; unit test in `publication-eligibility.test.ts`; live below-threshold 422 |
| Eligible publish + `data-passport-status=published` | **PASS** | same |
| Signed-out coach share HTTP 200, synthetic disclosure, no private drafts | **PASS** | short-expiry coach share; HTML must not contain `MARKER_REJECTED` / `MARKER_PRIVATE` / `MARKER_UNLINKED` / `MARKER_POST_APPROVAL` |
| Expiry 404 | **PASS** | 4s coach share then GET 404 |
| Studio inserts lasting recruiter share and persists it | **PASS** | message API poll contains `/passport/share/` after Insert |
| Revoke lasting share: original session GET 404 + fresh signed-out 404 | **PASS** | same |
| Studio stops offering insert; flags retained URL | **PASS** | insert button gone; “no longer the active share” visible |
| Cross-athlete publish 404; athlete cannot self-approve; parent cannot author; uninvited coach 404 | **PASS** | same |
| Mobile revoke control visible (390×844) | **PASS** | same |
| AI-outage 503 + mandatory manual subject persist | **PASS** | intercepted `/assist` 503; ordinary typing of subject; API poll then reload (not the leftover Saved chip) |
| Graph numeric ordinary typing (desktop + mobile) | **PASS** | `pressSequentially` height/testing; mobile `vertical_jump_in` = 29 |
| Live below-threshold HTTP 422 (separate fixture) | **PASS** | Cole as incomplete athlete, Reed as guardian reviewer; score &lt; 60; UI explanation; publish API 422 `below_threshold`; no usable share; status unchanged. 1.5m. Reed’s score was not lowered. Coach Hayes cannot open Passport (journey ceiling) and was not used as reviewer. |
| Below-threshold denial (unit) | **PASS** | `publication-eligibility.test.ts` |
| Review-boundary regression (rejected / private / unlinked / post-approval; re-review vs publish-alone; partial-failure revert) | **PASS** | `approved-share-scope.test.ts` (11) plus `passport.test.ts` source contract: `promoteOwnedProofCardsForShare` gone; publish path must not `isNull(passportProofCards.passportId)`. Unique markers are in this unit layer, not injected onto live Reed. |
| Beta freeze `f68801d` `appMode=preview` | **PASS** | read-only `https://beta.athletehouze.com/api/healthz` at 2026-09-10T23:10:02Z. No beta sign-in, write, or preview deploy. |
| Migration `0033_athlete_source_connections` | **NOT RUN** | intentionally unapplied |
| Real-data bulk-approve impact | **UNKNOWN** | this environment’s `DATABASE_URL` is `athlete_houze_football_beta_preview`, not production. No production proof-card audit. No mass-revoke. |
| Real three-athlete pilot | **NOT RUN** | not contacted; starts only after owner-led observation |
| GitHub Production `CLOUDFLARE_ACCOUNT_ID` automation | **FAIL** | Push to `main` ran [Deploy Athlete Houze production](https://github.com/Rexfordd2/athlete-houze/actions/runs/34541366013) job `verify-deploy-smoke`. Stopped at “Verify required deployment configuration”: `Missing production secret: CLOUDFLARE_ACCOUNT_ID`. No `build:sites` / `deploy:sites` in that run. Live SHA stayed `f1a8b40`. This session cannot write GitHub environment secrets (API 403). |
| Targeted Vitest (share scope + eligibility + passport) | **PASS** | 64 passed |
| Full live Playwright suite | **PASS** | 3 passed in 3.9m (setup + eligible + below-threshold) |
| `npm run build:sites` + `npm run deploy:sites` | **PASS** | baked and live `releaseSha=f1a8b4029ca2ac5155d10de84e84644e4f75ce8a` (Worker `a10b39bb-…`). Not rebuilt after e2e-only commits. |

Core is **PASS** because the complete eligible journey and the separate
below-threshold denial both succeeded on the final live product SHA.

## Remaining gaps

- GitHub Production deploy automation failed on missing
  `CLOUDFLARE_ACCOUNT_ID` in the `production` environment (run
  `34541366013`). This agent cannot set that secret (Actions secrets API
  403). Wrangler from this session remains the working production path.
  Do not re-dispatch that workflow until the secret is present.
- GameSpeed and Ledger remain not Connected; `0033` stays unapplied.
- Sponsor dimension remains 0; eligibility does not require it.
- Production proof-card rows that may have been blanket-approved before
  `f1a8b40` were not inspected here. Minimum targeted correction, if review
  history cannot establish consent, is still a later owner task — do not
  mass-revoke.
- Real athlete pilot remains **NOT RUN**. Success there is whether athletes
  can name a next action, an evidenced strength, a college-fit reason, a
  reviewed draft, and a realistic training action — measured from their
  feedback, not from this suite.

## Rollback

Do not destroy synthetic fixture data. Do not change beta. Do not apply or
reverse `0033`. Keep runtime secrets.

1. Wrangler rollback of Worker `athlete-houze` to
   `b97ddf36-d8f1-4a4f-89b1-fb24450b684e` (immediate previous, `a1c7833`)
   restores the blanket-approve defect — use only if `f1a8b40` itself is
   broken.
2. `ff5b2e62-13a4-4457-ad89-6f55758f4304` (`794c620`) or
   `3508d1de-ca04-4e4f-bee8-f5e0eac4aaef` (`84ec8f1` auth-repaired baseline).
3. Keep secret-change version `6dce6a0b-f2fb-467e-b14c-7c3a0ce1b89a` if
   rolling back past a secret rotation.

## Data / fixtures

Synthetic Preview Athlete Reed (eligible), Preview Parent Cole (incomplete
below-threshold athlete; also Reed’s guardian), and Preview Coach Hayes
(uninvited coach / disconnected-integration checks) only. No real-athlete
records were written. No GameSpeed or NIL facts were fabricated as live
verified performance.

Cole’s below-threshold review uses Reed as **guardian**. Coaches are
withheld from Athlete Passport by the existing `journey` ceiling; widening
that ceiling was out of scope.

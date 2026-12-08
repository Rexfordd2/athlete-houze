# Passport production completion status

Canonical record for the Passport publication candidate on athletehouze.com.
This is not a claim that software tests proved athlete confidence, motivation,
or recruiting outcomes. Software tests are necessary and insufficient for
launch completion.

Verification time (UTC): `2026-09-11T00:27:26Z`

Current-inventory recording (UTC): `2026-09-11T18:17:17Z` — documentation of
the supplied production audit artifact. This pass did not redeploy, did not
re-run Playwright, and did not repeat the classified production query.

Classification: **PASS** = executed and succeeded. **FAIL** = executed and
failed. **NOT RUN** = not executed this pass. **BLOCKED** = could not execute
because a required control is missing. **UNKNOWN** = executed a check that
could not classify the production data question. **COUNTED** = current
inventory was read from a classified production connection; this is not
historical access evidence and not athlete confidence.

## Release identity

| Item | Value |
| --- | --- |
| Live product / Worker-baked SHA | `ea742680e501409696caefed517f66188979a247` |
| Tested product SHA | `ea742680e501409696caefed517f66188979a247` (apex Playwright) |
| Main (post-consolidation) | Contains Worker-baked `ea74268` plus later docs/e2e/CI-collection commits. Live `/api/healthz` SHA is the Worker bake, not a later docs HEAD. |
| Production Worker | `athlete-houze` version `5dc6468c-9c26-40b8-9b1f-409d27e7c5cb` |
| Immediate previous Worker | `1144311f-49bb-47b6-a62b-5c3f17275810` (`188c8e6`, first sharing-fix deploy) |
| Prior reviewed-scope Worker | `a10b39bb-52e8-465f-ba03-c8a196e3c731` (`f1a8b40`) |
| Blanket-approval Worker (do not restore casually) | `b97ddf36-d8f1-4a4f-89b1-fb24450b684e` (`a1c7833`) |
| Secret-change Worker (keep secrets) | `6dce6a0b-f2fb-467e-b14c-7c3a0ce1b89a` |
| Live origin | https://athletehouze.com |
| Deploy path | `npm run build:sites` then `npm run deploy:sites` (`wrangler.jsonc`). Not GitHub Production workflow. Not Vercel. Product SHA `ea74268` was deployed before the passing live suite. Later commits are e2e/docs/CI-collection only. |
| Viewports in the live journey | 1280×720 desktop and 390×844 mobile |
| Sessions | Clerk ticket synthetic athlete / parent / coach; signed-out public share contexts |

`launchReady: true` on `/api/healthz` is **not** journey proof. The core gate
is the production Playwright journey below. A later docs/e2e descendant of
`ea74268` is not a production runtime regression.

## Root cause (legacy sharing exception)

`f1a8b40` replaced blanket publication approval with `approvedShareScope`.
`proofCardsForPublicShare()` still executed `if (!scope) return shareableLive`.
A published Passport with an active link and no valid scope could therefore
serve cards that were approved/shareable from the earlier `a1c7833` release.

That exception is closed on live SHA `ea74268`. Missing, malformed, or
unsupported scopes authorize no coach-visible proof. Live `approvalStatus`,
share-safe visibility, or a score cannot reconstruct approval.

## Corrected approval / publication / share behavior

- Approval writes `metadata.approvedShareScope` (card ids + content
  fingerprints of reviewable cards: owned, linked to this passport, not
  rejected, not `excludedFromShare`).
- Publish promotes **only** snapshot cards whose fingerprint still matches.
  Unlinked (`passportId IS NULL`) rows are not blanket-linked or approved.
- Missing snapshot ⇒ promote nothing and serve no proof cards. Newly added
  or edited cards stay private until re-review.
- Shared HTML uses `proofCardsForPublicShare()`: requires a valid scope;
  withdrawn permission (rejected, private, excluded, unlinked, removed)
  drops the card even if an old snapshot lists it. Remaining cards overlay
  reviewed title/summary/metrics/evidenceUrl/confidence.
- Share-link creation, Studio insert, and owner/reviewer UI share
  `isPassportShareUsable` / `shareReviewRequired` /
  `SHARE_REVIEW_REQUIRED_MESSAGE` ("Review required before sharing").
  Private editing stays available. First-review control stays **Approve**.
- Graph `publicEvidence` remains **live** observations with visibility
  `share_safe_passport`. The public page labels that block “Share-authorized
  Graph observations” and states they are not the reviewed proof-card
  snapshot. Do not claim all HTML is frozen.

Threshold remains `DEFAULT_PUBLISH_READINESS_THRESHOLD = 60`.

## Gates

| Gate | Result | Evidence |
| --- | --- | --- |
| Core eligible journey (refresh draft → Approve → Publish → signed-out coach view → Studio insert → revoke) | **PASS** | `e2e/production-completion.spec.ts` against https://athletehouze.com on live SHA `ea74268`; 2.5m. `PLAYWRIGHT_BASE_URL` was the apex, not beta. |
| Clerk setup | **PASS** | same spec (219ms) |
| `/api/auth/check` 200 | **PASS** | same eligible journey |
| `/api/athlete-context` 200 `READY` | **PASS** | same |
| GameSpeed / Ledger labeled not Connected | **PASS** | Intelligence tab in the eligible journey |
| Threshold remains 60 | **PASS** | `DEFAULT_PUBLISH_READINESS_THRESHOLD`; unit test in `publication-eligibility.test.ts`; live below-threshold 422 |
| Eligible publish + `data-passport-status=published` | **PASS** | same |
| Signed-out coach share HTTP 200, synthetic disclosure, no private drafts | **PASS** | short-expiry coach share |
| Expiry 404 | **PASS** | same |
| Studio inserts lasting recruiter share and persists it | **PASS** | same |
| Revoke lasting share | **PASS** | same |
| Studio stops offering insert; flags retained URL | **PASS** | same |
| Cross-athlete publish 404; athlete cannot self-approve; parent cannot author; uninvited coach 404 | **PASS** | same |
| Mobile revoke control visible (390×844) | **PASS** | same |
| AI-outage 503 + mandatory manual subject persist | **PASS** | same |
| Graph numeric ordinary typing (desktop + mobile) | **PASS** | same; Graph save helper now waits for the field-specific success status |
| Live below-threshold HTTP 422 (separate fixture) | **PASS** | Cole as incomplete athlete, Reed as guardian reviewer; 1.5m. Reed’s score was not lowered. Coach Hayes was not used as reviewer. |
| Legacy no-snapshot sharing exception closed (code + unit) | **PASS** | `approved-share-scope.ts` returns `[]` when `!scope`; unit tests in `approved-share-scope.test.ts` / `passport.test.ts` / `publication-eligibility.test.ts` |
| Adverse legacy / withdrawal / re-review fixtures (adapter-backed preview) | **PASS** | `legacy-share.integration.test.ts` inserts synthetic preview rows (legacy no-scope, invalid scope, rejected/private/excluded/unlinked/post-approval, withdrawal, explicit re-review) and asserts stored state plus `renderToStaticMarkup` HTML. Markers were inserted before asserting absence. Never wrote to production or beta. |
| Live production HTML of those same adverse markers | **NOT RUN / BLOCKED** | no authorized production fixture controls for inserting those markers on live Reed. Checking that live HTML lacks a marker that was never inserted is not exclusion evidence. |
| Beta freeze `f68801d` `appMode=preview` | **PASS** | read-only `https://beta.athletehouze.com/api/healthz` at 2026-09-11T00:27:34Z. No beta sign-in, write, or preview deploy. |
| Migration `0033_athlete_source_connections` | **NOT RUN** | intentionally unapplied |
| GameSpeed / Ledger / Stripe | **NOT RUN** | remain disconnected / manual checkout; `PROOF_SPRINT_CHECKOUT_URL` empty |
| Audit access (dedicated production connection) | **PASS** | Supplied audit artifact: dedicated production connection validated. Database `neondb`. Role `athlete_houze_audit_ro`. No `DATABASE_URL` fallback. Worker `DATABASE_URL` binding and preview env were not changed. |
| Production published-Passport scope audit (current inventory) | **COUNTED** | Same artifact. `published_passports=1`, `active_share_links=0`, `published_with_active_link=0`, valid/missing-or-invalid active scopes=`0/0`, distinct affected proof cards=`0`. No current-inventory re-review list. No mass-revoke. No invented approvals. Current inventory is not historical access evidence. |
| Real three-athlete pilot | **NOT RUN** | pack: `docs/pilot/OWNER_LED_PRODUCTION_ATHLETE_PILOT.md`. Not contacted. No invented observations. Software tests are not athlete confidence. |
| GitHub Production environment configuration | **FAIL** | Push of consolidated `main` ran [Deploy Athlete Houze production](https://github.com/Rexfordd2/athlete-houze/actions/runs/34547199921) on `16efa61`. Stopped at “Verify required deployment configuration”: `Missing production secret: CLOUDFLARE_ACCOUNT_ID`. The same job’s env also showed empty `CLOUDFLARE_API_TOKEN` and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`. No `build:sites` / `deploy:sites` in that run. Live SHA stayed `ea74268`. This session cannot write GitHub environment secrets or variables (API 403). Earlier identical miss: [34541366013](https://github.com/Rexfordd2/athlete-houze/actions/runs/34541366013). Do not re-dispatch either run until the three fields exist. Wrangler is the working deploy path. |
| GitHub Verify on the sharing-fix descendant | **PASS** | [34546678708](https://github.com/Rexfordd2/athlete-houze/actions/runs/34546678708) on `16efa61`: typecheck, lint, `npm test`, `build`, `build:sites`. The earlier fail on `ea74268` ([34545635938](https://github.com/Rexfordd2/athlete-houze/actions/runs/34545635938)) was collection-time `getDb()` in the skipped preview suite; that is fixed on the descendant. Separate prior Verify [34541345727](https://github.com/Rexfordd2/athlete-houze/actions/runs/34541345727) succeeded and is not a deploy. |
| Full live Playwright suite | **PASS** | 3 passed in 4.0m on apex `ea74268` (setup + eligible + below-threshold). Log: `/opt/cursor/artifacts/production_completion_e2e_37e0bd8.log` |
| `npm run build:sites` + `npm run deploy:sites` | **PASS** | baked and live `releaseSha=ea742680e501409696caefed517f66188979a247` (Worker `5dc6468c-…`). Not rebuilt after e2e/CI-collection commits. |

Core eligible + below-threshold journeys are **PASS** on the final live
product SHA. That is not athlete confidence and not launch completion.

## Production-data inventory (current, not historical)

Audit access and current production inventory are **complete**. Historical
production sharing impact remains **UNKNOWN**.

Current classified production inventory from the supplied audit artifact
(dedicated production connection; no `DATABASE_URL` fallback):

| Metric | Value |
| --- | --- |
| `database_name` | `neondb` |
| `database_role` | `athlete_houze_audit_ro` |
| `published_passports` | 1 |
| `active_share_links` | 0 |
| `published_with_active_link` | 0 |
| valid / missing-or-invalid active scopes | 0 / 0 |
| distinct affected proof cards | 0 |
| current-inventory re-review list | none |

No currently published Passport has an active unexpired share link, so there
is no current-inventory owner re-review list. Do not mass-revoke. Do not
invent approvals.

This current snapshot **cannot** establish who saw what before `ea74268`.
Historical production sharing impact remains **UNKNOWN**. Adverse live HTML
fixtures remain **NOT RUN / BLOCKED**.

The session preview `DATABASE_URL` was not used for these counts. Worker
secret values were not read or replaced. Worker `DATABASE_URL` binding and
preview env were not changed.

Safe runtime behavior on `ea74268`: a missing/invalid scope now serves **no**
coach-visible proof cards, even if live rows are still approved/shareable.
That reduces live HTML exposure going forward. It does not inventory who was
shown what before this deploy, and it does not invent a replacement approval.

## Remaining gaps

- GitHub `production` environment still needs three fields at
  Settings → Environments → `production` (values stay out of git/chat):
  1. Secret `CLOUDFLARE_ACCOUNT_ID`
  2. Secret `CLOUDFLARE_API_TOKEN` for the intended production account/Worker
  3. Variable `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` for the production Clerk instance
  Wrangler from an authorized session remains the working production path.
- Historical production sharing impact remains **UNKNOWN**. Current
  inventory (`published_with_active_link=0`) cannot establish who saw what
  before `ea74268`.
- GameSpeed and Ledger remain not Connected; `0033` stays unapplied.
- Sponsor dimension remains 0; eligibility does not require it.
- Real athlete pilot remains **NOT RUN**. Success there is whether athletes
  can name a next action, an evidenced strength, a college-fit reason, a
  reviewed draft, and a realistic training action — measured from their
  feedback, not from this suite. None of the unfinished gates above is a
  start-the-pilot blocker for a new observation on the live SHA.

## Rollback

Do not destroy synthetic fixture data. Do not change beta. Do not apply or
reverse `0033`. Keep runtime secrets.

1. Do **not** restore Worker `b97ddf36-d8f1-4a4f-89b1-fb24450b684e`
   (`a1c7833`) unless the only goal is to study the blanket-approve defect.
2. If `ea74268` / `5dc6468c-…` itself is broken, prefer
   `a10b39bb-52e8-465f-ba03-c8a196e3c731` (`f1a8b40`) — reviewed-scope
   behavior with the legacy no-snapshot fallback still present.
3. `ff5b2e62-13a4-4457-ad89-6f55758f4304` (`794c620`) or
   `3508d1de-ca04-4e4f-bee8-f5e0eac4aaef` (`84ec8f1` auth-repaired baseline).
4. Keep secret-change version `6dce6a0b-f2fb-467e-b14c-7c3a0ce1b89a` if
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

Adverse proof-card markers exist in preview adapter fixtures and unit tests,
not as a production HTML injection on live Reed.

## Owner-led athlete pilot (prepared, not run)

Use `docs/pilot/OWNER_LED_PRODUCTION_ATHLETE_PILOT.md` on production
(athletehouze.com), not beta. Three athletes, normal sign-in, unaided after
a brief orientation. Capture their own confidence/motivation words. Do not
contact participants from this repository. Do not invent feedback.
GameSpeed and Ledger stay disconnected; that honest disabled state does not
invalidate a passing core journey and does not replace the pilot.

Live origin at this pass remained https://athletehouze.com on Worker-baked
`ea74268`. Main `b9017e0` still contains that product plus later
docs/e2e/CI-collection commits. No product redeploy was performed.

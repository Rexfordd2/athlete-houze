# Passport production completion status

Canonical record for the Passport publication candidate on athletehouze.com.
This is not a claim that software tests proved athlete confidence, motivation,
or recruiting outcomes.

Verification time (UTC): `2026-09-10T21:51:00Z`

Classification: **PASS** = executed and succeeded. **FAIL** = executed and
failed. **NOT RUN** = not executed this pass. Unit-only negative coverage is
labeled separately from a live below-threshold HTTP denial.

## Release identity

| Item | Value |
| --- | --- |
| Final candidate / live SHA | `a1c7833d8172a3484a1f4756cf92feec48b99aab` |
| Branch | `cursor/passport-completion-4b36` |
| Production Worker | `athlete-houze` version `b97ddf36-d8f1-4a4f-89b1-fb24450b684e` |
| Pre-this-revision Worker | `ff5b2e62-13a4-4457-ad89-6f55758f4304` (`794c620`) |
| Rollback (auth-repaired baseline) | `3508d1de-ca04-4e4f-bee8-f5e0eac4aaef` (`84ec8f1`) |
| Secret-change Worker (keep secrets) | `6dce6a0b-f2fb-467e-b14c-7c3a0ce1b89a` |
| `origin/main` (not merged) | `84ec8f110a2c5c4665fbf2867c780f112bacfddc` |
| Live origin | https://athletehouze.com |
| Deploy path | `npm run build:sites` then `npm run deploy:sites` (Wrangler). Not GitHub Production workflow. Not Vercel. |
| Viewports in the live journey | 1280×720 desktop and 390×844 mobile |
| Sessions | Clerk ticket synthetic athlete / parent / coach; signed-out public share contexts |

`launchReady: true` on `/api/healthz` is **not** journey proof. The core gate
is the production Playwright journey below.

## Root cause

Two readiness numbers existed. `get-athlete-passport` computed a fresh
breakdown while the workspace headline and `publish-athlete-passport` used the
stored `passport.readinessScore`. Approval did not refresh that stored score.
Publish failures were generic 500s.

On the synthetic Reed fixture, missing wiring kept the **current** score below
60 even after Graph/Board edits:

- Recruiting Board targets were not counted as recruiting rows.
- Voice observations were not mapped into strengths/goals/weaknesses.
- HTTPS film URLs were not merged as ready content assets.
- Self-reported testing (`forty_yard_s`, `vertical_jump_in`,
  `competition_stat`) did not count as assessment presence.
- Current-week Autopilot **plans** did not count as weekly-review evidence.
- Unsubmitted todos inflated the review queue; internal `agent_run` items
  zeroed Review.

Formula weights and the threshold of **60** were not changed. Sponsor stayed 0.
GameSpeed and Ledger stayed unavailable.

A later journey failure was not share-token resolution: leftover “Link
revoked” copy made the e2e wait a no-op, so GET hit a still-active leftover
URL. Insert Passport link also failed to persist when navigation cancelled the
800ms autosave, so Studio could not flag the retained URL after a correct
revoke.

## Focused changes

- One `evaluatePublicationEligibility` used by UI, server action, and API.
  Publish re-evaluates the current score. Expected ineligibility is 422/409
  with a stable `code` and next action. Unauthorized callers still get 404.
- Score refresh persists the derived score only; it does not rewrite approved
  narrative.
- Supported input wiring listed above; Review ignores `agent_run`.
- Headline uses current score; Publish stays disabled when ineligible.
- Insert Passport link explicit-saves the new body.
- Share pages already send private no-store cache headers.

## Gates

| Gate | Result | Evidence |
| --- | --- | --- |
| Core eligible journey (approve → publish → signed-out coach view → Studio draft with link → revoke) | **PASS** | `e2e/production-completion.spec.ts` against https://athletehouze.com on live SHA `a1c7833`; 2 passed in 2.6m |
| `/api/auth/check` 200 | **PASS** | same spec |
| `/api/athlete-context` 200 `READY` | **PASS** | same spec |
| GameSpeed / Ledger labeled not Connected | **PASS** | Intelligence tab assertion in the same spec |
| Threshold remains 60 | **PASS** | `DEFAULT_PUBLISH_READINESS_THRESHOLD`; unit test in `publication-eligibility.test.ts` |
| Eligible publish + `data-passport-status=published` | **PASS** | same spec |
| Signed-out coach share HTTP 200, synthetic disclosure, no private drafts | **PASS** | short-expiry coach share in the same spec |
| Expiry 404 | **PASS** | 4s coach share then GET 404 |
| Studio inserts lasting recruiter share and persists it | **PASS** | message API poll contains `/passport/share/` after Insert |
| Revoke lasting share: original session GET 404 + fresh signed-out 404 | **PASS** | same spec |
| Studio stops offering insert; flags retained URL | **PASS** | insert button gone; “no longer the active share” visible |
| Cross-athlete publish 404; athlete cannot self-approve; parent cannot author; uninvited coach 404 | **PASS** | same spec |
| Mobile revoke control visible (390×844) | **PASS** | same spec |
| Live below-threshold HTTP 422 on this fixture | **NOT RUN** | Reed was already ≥ 60 on this pass; the spec only exercises live 422 when current score is still below 60, and that branch is a hard fail of the positive path |
| Below-threshold denial (unit) | **PASS** | `publication-eligibility.test.ts`: stored 90 / current 18 → ineligible `below_threshold`; threshold 59 → ineligible; HTTP mapping covered by publish API tests |
| Beta freeze `f68801d` `appMode=preview` | **PASS** | read-only `https://beta.athletehouze.com/api/healthz` |
| Migration `0033_athlete_source_connections` | **NOT RUN** | intentionally unapplied |
| Real three-athlete pilot | **NOT RUN** | starts only after core PASS; not contacted |
| GitHub Production `CLOUDFLARE_ACCOUNT_ID` automation | **NOT RUN** | Wrangler path used; historical Actions gap is separate |
| Full Vitest | **PASS** | 2186 passed, 1 skipped |
| `npm run build:sites` + `npm run deploy:sites` | **PASS** | baked and live `releaseSha=a1c7833d8172a3484a1f4756cf92feec48b99aab` |

Core is **PASS** because the complete eligible journey succeeded on the final
live SHA. A correct below-threshold rejection is recorded as the unit
negative test; it does not replace the positive journey.

## Remaining gaps

- `origin/main` is still `84ec8f1`. This candidate is not merged.
- GitHub Production deploy automation still lacks `CLOUDFLARE_ACCOUNT_ID`.
- GameSpeed and Ledger remain not Connected; `0033` stays unapplied.
- Sponsor dimension remains 0; eligibility does not require it.
- Live below-threshold 422 was not re-hit on Reed because the fixture is now
  eligible. Re-run that HTTP denial on a separate incomplete synthetic if a
  live 422 artifact is required.
- Real athlete pilot remains **NOT RUN**. Success there is whether athletes
  can name a next action, an evidenced strength, a college-fit reason, a
  reviewed draft, and a realistic training action — measured from their
  feedback, not from this suite.

## Rollback

Do not destroy synthetic fixture data.

1. Wrangler rollback of Worker `athlete-houze` to
   `ff5b2e62-13a4-4457-ad89-6f55758f4304` (immediate previous code) or
   `3508d1de-ca04-4e4f-bee8-f5e0eac4aaef` (`84ec8f1` auth-repaired baseline).
2. Keep secret-change version `6dce6a0b-f2fb-467e-b14c-7c3a0ce1b89a` if
   rolling back past a secret rotation.
3. Do not change beta. Do not apply or reverse `0033` as part of rollback.

## Data / fixtures

Synthetic Preview Athlete Reed, Preview Parent Cole, and Preview Coach Hayes
only. No real-athlete records were written. No GameSpeed or NIL facts were
fabricated as live verified performance.

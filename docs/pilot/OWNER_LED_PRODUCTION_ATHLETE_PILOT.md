# Owner-led production athlete pilot

**Status: NOT RUN**

This pack is for the owner after the core eligible journey and the legacy
sharing protection pass on athletehouze.com. It is not a software-test
substitute for athlete confidence, motivation, or launch completion.

Do not contact participants from this repository. Do not invent feedback.
Do not enter real identities into git. Keep GameSpeed and Ledger labeled
disconnected; Stripe stays disabled. Their honest disabled state does not
replace or invalidate a passing core journey. Beta stays frozen and
read-only at `f68801d5e40da527fbd9ab1262db9d6078a30627`. Threshold stays 60.
Do not apply `0033_athlete_source_connections`. Do not redeploy for this
observation.

Current production inventory (supplied audit artifact): one published
Passport, zero active share links, zero missing-or-invalid active scopes,
zero distinct affected proof cards. There is no current-inventory re-review
list. Historical sharing impact remains **UNKNOWN** — do not reuse old
sharing links as if that history were cleared.

## Where to run

| Item | Value |
| --- | --- |
| Product | https://athletehouze.com |
| Accounts / content | current reviewed production accounts only |
| Sign-in | normal sign-in and onboarding — not synthetic Clerk ticket sign-in |
| Beta | do not sign in, write, or deploy `https://beta.athletehouze.com` |
| Sharing links | no current-inventory re-review list (`active_share_links=0`). Do not reuse unknown historical links. New shares still require reviewed scope. |
| Integrations | GameSpeed and Ledger stay disconnected; Stripe remains manual / disabled |

The football preview invite copy in `ATHLETE_HOUZE_FOOTBALL_PRIVATE_PILOT.md`
targets the isolated beta preview and is **not** this production
observation. Do not send athletes to beta for this production pilot.

## Verified production starting links

Live origin and the authenticated tools below were exercised on live SHA
`ea74268` by `e2e/production-completion.spec.ts` against
https://athletehouze.com (core eligible journey **PASS**). Use them as the
owner starting points. Do not send athletes to beta or to the preview
football invite URL.

This pilot uses **normal Clerk sign-in**, not the ticket identities from
that suite. Start at https://athletehouze.com/sign-in, then continue into
the verified dashboard links.

| Owner task | Starting link | Notes |
| --- | --- | --- |
| Product origin | https://athletehouze.com | Live Worker `athlete-houze` `5dc6468c-…`. Not beta. |
| Sign in / onboarding | https://athletehouze.com/sign-in | Normal Clerk path for this pilot. Not the ticket helper used in the live suite. |
| Home / next action | https://athletehouze.com/dashboard | Eligible-journey Home / next-action surface. |
| Autopilot | https://athletehouze.com/dashboard/autopilot | Same live journey. |
| Intelligence (disconnected integrations) | https://athletehouze.com/dashboard/intelligence | GameSpeed and Ledger stay labeled not Connected. |
| Athlete Graph (evidenced strength) | https://athletehouze.com/dashboard/athlete-graph | Profile / Evidence tabs in the eligible journey. |
| Message Studio (reviewable draft) | https://athletehouze.com/dashboard/recruiting-board/drafts | Copy-only. No auto-send. |
| Athlete Passport (reviewed draft / sharing) | https://athletehouze.com/dashboard/passport | Sharing tab: `?tab=sharing`. New shares need reviewed scope. |

Do **not** use:

- `https://beta.athletehouze.com`
- `https://athlete-houze-football-beta-preview.athlete-houze.workers.dev/football`

## Format

Three consenting athletes, individually, with appropriate parent/support
participation. Give a short orientation, then observe before helping. Record
any help you provide.

Recommended Saturday presentation: treat the core as a **guided pilot**
until these observations support a wider invitation. Demonstrate current
approved content and disclose disconnected integrations.

## What the owner observes (checklist)

For each athlete, record whether they could:

1. Sign in and complete onboarding without operator rescue
2. Save work and return to it later
3. Name a clear next action
4. Point to an evidenced strength (from their own records)
5. Give a college-fit reason in their own words
6. Produce a reviewable Passport draft
7. Name a realistic development / training action

Use the existing scorecard and feedback sheets. Do not copy identities
into this repository.

## Tasks and evidence

| Task | Evidence to record |
| --- | --- |
| Sign in, save, leave, and return | Athlete recovers their own saved work; note any rescue needed. |
| Identify the next action | Athlete explains what to do next in their own words. |
| Explain a strength and college fit | Athlete points to supporting records and a specific, honest fit reason. |
| Prepare outreach | Athlete produces a reviewable school-specific draft with the intended Passport link; copy remains manual sending. |
| Choose development work | Athlete names a realistic training/development action and when they will do it. |

Ask before and after:

- “How clear are you about your next step?”
- “How confident do you feel taking it?”

Use the same 1–5 scale, then ask why. Also ask, “What made you feel
encouraged, confused, or discouraged?” Record their words rather than
supplying the answer.

These map onto the existing scorecard fields (athlete confidence
before/after, next actions understood, facilitator intervention, technical
issue category) without copying identities into this repository.

## Suggested decision rule

Resolve any sign-in, data-loss, ownership, consent, or sharing failure
before wider enrollment. If athletes repeatedly need guidance to find the
next step or explain the value, revise those specific flows and repeat the
affected task. A small pilot informs the immediate launch decision; it does
not establish long-term athletic improvement.

Fix demonstrated blockers afterward rather than adding speculative features.

## Existing pack to use

| File | Use |
| --- | --- |
| [OPERATOR_FIRST_INVITE_CHECKLIST.md](./OPERATOR_FIRST_INVITE_CHECKLIST.md) | Adult-eligibility and support checks only. Ignore its preview URL; this pilot is production. |
| [FEEDBACK_TEMPLATE.md](./FEEDBACK_TEMPLATE.md) | Athlete/parent confidence and motivation notes, plus the before/after questions above |
| [INVITE_TRACKER_TEMPLATE.md](./INVITE_TRACKER_TEMPLATE.md) | Tracker columns only — no PII in git |
| [INCIDENT_TEMPLATE.md](./INCIDENT_TEMPLATE.md) | Safe incident fields |
| [../ops/founding-athlete-pilot/session-scorecard.md](../ops/founding-athlete-pilot/session-scorecard.md) | Per-session measurement |

## Gates this pilot does not close

- GameSpeed connected
- Ledger / NIL Roster connected
- Stripe live checkout
- Broad redesign
- Launch completion as a market claim
- Historical production sharing inventory (current inventory is counted; history stays UNKNOWN)
- GitHub Production environment secrets (Wrangler remains the working deploy path)

Software tests, including the production Playwright journeys, remain
necessary and insufficient. This pilot stays **NOT RUN** until the owner
performs it.

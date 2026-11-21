# Founding Athlete Pilot — Operations Runbook

**Superseded for selling:** Discovery sessions only. The $149 Proof Sprint is sold with [revenue-execution](./revenue-execution/README.md).

**Classification:** Internal operator runbook  
**Public label:** Founding Athlete Pilot  
**Canonical route:** `/founding-athlete`  
**Status:** Manual and guardian-first  

This document never contains real participant names, emails, phone numbers, school records, medical information, or other private athlete data.

## Evidence system (operator pack)

For consistent 5–10 session discovery, de-identified logging, hypothesis scoring, and go/no-go gates, use:

**[founding-athlete-pilot/README.md](./founding-athlete-pilot/README.md)**

| Pack file | Purpose |
|-----------|---------|
| [session-scorecard.md](./founding-athlete-pilot/session-scorecard.md) | Per-session measurement scales |
| [facilitator-worksheet.md](./founding-athlete-pilot/facilitator-worksheet.md) | One-session facilitator checklist |
| [deidentified-session-log.csv](./founding-athlete-pilot/deidentified-session-log.csv) | Aggregate codes only (no PII) |
| [pilot-synthesis-template.md](./founding-athlete-pilot/pilot-synthesis-template.md) | Cohort synthesis + hypotheses |
| [decision-gates.md](./founding-athlete-pilot/decision-gates.md) | Gates A–E + testimonial blockers |
| [outreach-and-follow-up-scripts.md](./founding-athlete-pilot/outreach-and-follow-up-scripts.md) | Invitation and follow-up drafts |

This runbook remains the session procedure source of truth. The evidence pack does not replace it.

---

## Pilot objective

Convert the existing session-only recruiting and Portfolio Preview experience into guided pilot conversations with real athletes and families. Measure clarity of next actions, usefulness of the portfolio preview, and willingness to continue into a paid service — without activating saved profiles, publishing, sharing, outreach, checkout, or NIL execution.

## Eligible participant bands

| Band | Eligibility | Who initiates |
|------|-------------|---------------|
| Under 13 | Not eligible for this pilot | Do not collect information; general parent contact only |
| Ages 13–17 | Eligible with guardian participation | Parent or guardian must initiate |
| Ages 18+ | Eligible | Adult athlete may self-initiate |

Recommended first cohort:

- 5–10 guided athlete/family sessions
- Athletes and families first
- Initial outreach focused on the existing Orange County private-school beachhead
- Outreach targets only (not claimed partnerships): Calvary Chapel Costa Mesa; Whittier Christian Schools

Do **not** place school names in public product copy unless an actual partnership is documented.

## Guardian participation rule

- For athletes 13–17, a parent or guardian must start and attend the fit conversation.
- Controlling an email address does not prove legal guardianship; proceed with ordinary family confirmation on the call.
- Under-13 users must not be onboarded into this pilot and must not have athlete information collected through Athlete Houze.

## Pre-session checklist

Operator:

- [ ] Confirm the family reached out through the approved Partner With Us / founding-pilot contact path
- [ ] Confirm age band and initiator (guardian vs adult athlete) without requesting DOB through the product
- [ ] Prepare session links: `/experience`, `/recruiting-board`, `/portfolio-preview`, `/founding-athlete`
- [ ] Confirm restricted flags remain fail-closed (saving, uploads, publishing, sharing, outreach, NIL, checkout)
- [ ] Confirm no application form, upload, or payment flow will be used
- [ ] Block 45–60 minutes; join from a quiet workspace
- [ ] Open a clean browser profile or use reset so prior session athlete data is cleared

Family (share verbally or by email — not through an in-app form):

- [ ] Parent/guardian present for ages 13–17
- [ ] Recruiting facts they already know (position, class year, regions, film availability) — shared live on the call only
- [ ] Questions about next actions and missing proof

## Facilitator script

Opening:

> Thanks for talking with Athlete Houze. This is the Founding Athlete Pilot — a human-guided session using our current recruiting and portfolio-preview tools. It is not a scholarship evaluation, not a promise of recruiting interest, and not a saved public profile.

Boundaries:

> What you type in the session stays in that browser tab. Refreshing or resetting clears it. Athlete Houze does not save athlete profiles in this pilot, publish them, or contact coaches for you.

Initiator check:

> For athletes 13–17, a parent or guardian should lead this conversation. Adult athletes 18+ may continue on their own.

Offer:

> We will walk recruiting intake, college-fit exploration, Recruiting Board review, Portfolio Preview, evidence gaps, a parent explanation, and a manual next-action plan.

Close:

> You leave with clearer next steps. Any continued service or participation terms are discussed separately. No payment is collected through the website today.

## Live session sequence

1. Recruiting intake (`/experience`)
2. College-fit exploration
3. Recruiting Board review (`/recruiting-board` or board surface in experience)
4. NILRoster Portfolio Preview (`/portfolio-preview`)
5. Evidence and missing-proof review
6. Parent explanation
7. Manual next-action plan

Keep the family on session tools. Do not invent connected integrations for Vanta, GameSpeed, NIL Base, sponsor discovery, school networks, or external NILRoster systems.

## Privacy explanation

Use this language:

- The current product demonstration is session-only.
- Athlete inputs are not saved by Athlete Houze, published, or shared with recruiters, coaches, sponsors, or the public.
- Refreshing or resetting clears the session.
- External email providers do not inherit Athlete Houze session-only behavior.
- Do not ask the family to upload documents into Athlete Houze during this phase.

## Prohibited information

Do not collect, store in the repository, paste into docs, or attach to analytics:

- Athlete legal name as a durable record in product systems
- Date of birth
- Home address
- Phone number (beyond ordinary operator email reply outside the product)
- Medical information
- Academic transcripts or full academic records
- Private recruiting correspondence
- Social handles requested by Athlete Houze forms (none exist on the funnel)
- Payment card data

Do not:

- Create athlete accounts for the pilot
- Enable private profile saving
- Accept uploads
- Publish profiles
- Contact schools or coaches on the family’s behalf
- Promise scholarships or recruiting interest
- Process payments through the website
- Execute NIL agreements
- Create sponsor exposure

## Observation checklist

During/after each session, note only aggregate or de-identified observations:

- [ ] Family completed the seven-step journey
- [ ] Family can state their next actions in their own words
- [ ] Points of confusion (which step / which label)
- [ ] Missing-information patterns (categories only, not athlete values)
- [ ] Portfolio Preview usefulness (useful / unclear / not useful)
- [ ] Parent confidence after explanation (higher / same / lower)
- [ ] Requested saved-profile functionality? (yes/no)
- [ ] Willingness to continue into a paid service discussion? (yes/no/unsure)

## Feedback questions

Ask verbally; do not add an in-product survey that collects athlete fields:

1. What was clearest about the session?
2. What was most confusing?
3. Which next action will you take this week?
4. Did the Portfolio Preview help you see missing proof?
5. Would you want a saved private profile later if legal gates allow it?
6. Would you continue into a paid guided service if scope and terms fit?

## Manual follow-up process

1. Reply from the monitored operator inbox used by Partner With Us.
2. Summarize next actions the family already agreed to — without storing a durable athlete profile in Athlete Houze.
3. If they want another session, schedule manually outside the product.
4. If they ask to pay or join a membership, explain that checkout is not activated and scope is discussed on a fit call.
5. Never enable production migrations, private saving, publishing, sharing, outreach, or NIL execution to “close” a follow-up.

## Incident / escalation process

Escalate immediately when:

- A user under 13 appears to be providing personal information
- A family believes Athlete Houze will contact coaches automatically
- A family believes a scholarship or recruiting interest is guaranteed
- Private athlete data was pasted into docs, tickets, analytics, or public channels
- A payment or upload path appears live unexpectedly
- A restricted feature flag appears enabled in production

Actions:

1. Stop the session activity that risks further collection or misrepresentation
2. Clear the browser session / ask the family to refresh or reset
3. Correct the misunderstanding with accurate boundary language
4. Document the incident without athlete PII in `docs/pilot/INCIDENT_TEMPLATE.md` style notes
5. Notify the founder/operator owner before continuing outreach

## Success criteria

Measure:

- Families completing the journey
- Families understanding their next actions
- Points of confusion
- Missing information patterns
- Portfolio usefulness
- Parent confidence
- Requests for saved-profile functionality
- Willingness to continue into a paid service

Do **not** measure success by invented seat scarcity, fake testimonials, or promised scholarship outcomes.

## Pilot exit criteria

The first cohort may exit when:

- 5–10 guided sessions are completed with observation notes, **or**
- Repeated blockers show the offer cannot be delivered honestly without banned capabilities, **or**
- Legal/product gates change and a new authorized phase begins

Exit does **not** mean:

- Founding Athlete Membership is live
- Saved NILRoster profiles are live
- Athlete Houze full platform is complete

Retain:

- Athletes/families: FIRST CUSTOMER
- Founding Athlete Pilot: MANUAL AND GUARDIAN-FIRST
- Session tools: AVAILABLE
- Saved athlete profiles: BLOCKED
- Athlete uploads: DISABLED
- Profile publishing: DISABLED
- Third-party sharing: DISABLED
- Automated outreach: DISABLED
- Checkout: NOT ACTIVATED
- NIL Base: NOT THE CURRENT PHASE
- Athlete Houze full platform complete: NO

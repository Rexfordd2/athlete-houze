# Revenue execution — first paying Proof Sprint

**Status:** Operator pack for the offer already on https://athletehouze.com  
**Checked:** Friday, November 20, 2026, 8:13 PM Pacific  
**Live release:** `fa62b98c1ca3661e2b5bace936cdbddc5b4ffee8` (same commit as `main`)  
**Does not:** reopen NIL Roster authenticated acceptance, apply NIL Roster migrations, turn on automated outreach, add a product, or turn on subscription billing.

Use this pack to acquire and fulfill one paying family with the service that is already public. The canonical procedure for the case itself remains [the Proof Sprint runbook](../founding-athlete-proof-sprint-runbook.md).

| File | Use it for |
| --- | --- |
| [field-acquisition.md](./field-acquisition.md) | Game-day and training-event process |
| [sales-materials.md](./sales-materials.md) | Pitches, offer explanation, reservation and follow-up messages |
| [fulfillment-checklist.md](./fulfillment-checklist.md) | One-page checklist for one customer |
| [manual-case-file.md](./manual-case-file.md) | Auditable paper record when a step cannot be written in the app |

The earlier unpaid discovery scripts in [founding-athlete-pilot](../founding-athlete-pilot/README.md) are not the sales script. The public price is $149, paid in person.

## What already works

Confirmed on the live site in this check. No account was signed in. No credential was entered.

| Surface | Result |
| --- | --- |
| `GET /api/healthz` | 200. `appMode=production`. Database configured and reachable. Legal configuration ready. Private onboarding allowed. |
| `GET /opportunity-scan` | 200. Title: Free Athlete Opportunity Scan. No Stripe checkout URL. |
| `GET /proof-sprint` | 200. Founding Athlete Proof Sprint, **$149 one-time · in person**, `data-proof-sprint-checkout="manual"`, reservation mailto to the existing operator inbox, under-13 refusal, 72-hour wording. No Stripe URL. |
| `GET /privacy` | 200. Version `privacy-2026-09-05`. |
| `GET /terms` | 200. Version `terms-2026-09-05`. |
| `GET /sign-in` | 200. Sign-in page renders. |
| `GET /dashboard/proof-sprint-cases` while signed out | 307 to `/sign-in`. The case list is not public. |

The app already encodes the commercial rules: football only, ages 13–17 require a linked guardian who saved the current privacy and terms, under 13 is refused, a free scan does not open a case, payment is an append-only in-person ledger, and delivery is refused until the six deliverables are approved, the review is held, and a paid case is paid in full.

Vanta, GameSpeed, and NIL Roster are not part of this delivery. The runbook already says they are not required. A missing saved Athlete Graph or FitMap is handled with a manual evidence note that says what was checked.

## What this pack does not prove

These were not exercised, and they are not claimed as operational:

- Signing in, unlocking `/dashboard/proof-sprint-cases`, opening a case, or recording a receipt in production.
- Whether the operator credential in the secret store matches what the founder has. The value was not read.
- A real family’s account save, consent acknowledgement, or Recruiting Board save.
- Collection of money. There is no paying customer yet.
- The public health flag `authenticatedWorkflowReady`. It was `true` on this health response. That flag is not a new authenticated acceptance pass, and it is not NIL Roster acceptance.

`demoReadonly: true` on health means demo mutations are off. That is the production default. It is not evidence that a real family’s saved board can or cannot be written.

## How to take the first customer

1. Read [sales-materials.md](./sales-materials.md) out loud once before the event.
2. Work the event with [field-acquisition.md](./field-acquisition.md). Talk to a parent or an adult athlete. Do not collect information from anyone under 13.
3. Reserve the consultation only after you can personally finish the sprint inside 72 hours of the last start condition.
4. At the consultation, walk [fulfillment-checklist.md](./fulfillment-checklist.md).
5. Write the case in `/dashboard/proof-sprint-cases` when that board unlocks. Where a save or approval cannot be written, fill [manual-case-file.md](./manual-case-file.md) the same day and copy the facts into the app when it accepts them.
6. Collect $149 only in person, only after the age and guardian checks, and only into your own receipt book. Then record the same amount, date, method, and receipt number on the case. Never write a card number.

## Blockers

### Launch-critical — you have to do these

Nothing in the software has to change before the first in-person sale. These still have to happen in the real world, and only you can do them:

- Choose one event and one 72-hour window you will actually keep.
- Carry the receipt book and the in-person method you already use (cash, or the card reader you control).
- Read the operator inbox the public reservation button already uses, and answer the parent or adult athlete from it.
- At the consultation, sign in and open the case board. If the unlock fails, keep the manual case file and do not describe the app ledger as updated.
- Produce the six deliverables and hold the 20-minute review inside the window. A second pass checks the shortlist, the wording, and the parent summary before you mark delivered.

### Deferrable — do not do these to get the first customer

- NIL Roster authenticated production acceptance. Leave that issue deferred.
- NIL Roster database migrations and automated coach email or reporting.
- Vanta companion access, GameSpeed connection, and any new app.
- Online checkout, payment links, and subscriptions.
- A price test above $149.
- A scheduling product. Confirm the time by email or in person.
- A new production deploy. The current worker is already serving the offer. Do not ship a worker to make this pack live.
- Public testimonials or case studies.

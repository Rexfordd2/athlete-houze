# Founding Athlete Proof Sprint runbook

## Launch contract

- Free access: Athlete Houze basic membership, the football Athlete Opportunity Scan (3–5 minutes), and the public GameSpeed experience. No Proof Sprint purchase is required.
- Existing approved first-team access: complimentary Proof Sprint via existing explicit `paymentStatus: comped` packages; never issue a complimentary Proof Sprint automatically when a new family saves a free intake.
- Commercial offer: Founding Athlete Proof Sprint, **$150 once, paid in person**. The existing six deliverables and 20-minute review remain included.
- Delivery promise: within 72 hours after required intake, current adult/guardian consent and authorized operator acceptance into available capacity. Paid acceptance additionally requires a verified settled $150 in-person payment.
- Operating label: **guided beta**. The customer experience is partially manual and human checked.
- Do not promise scholarships, roster spots, coach contact, NIL deals, athletic improvement, or income.
- Consulting beyond the included review: **$65 per hour**, contracted separately. Do not add another module until repeated paid-customer evidence identifies the need.
- Proposed companion benefit: **60 consecutive days** of premium Athlete Houze Intelligence and Vanta/NIL Roster access, starting **only after all three accounts have been independently verified and activated**, with no automatic renewal. Until companion activation is end-to-end verified, this remains a conditional future benefit, never a guaranteed live feature.

The current self-serve scan supports football recruiting inputs. Treat other sports as manual requests and accept them only when the operator can produce a responsible FitMap.

## Before opening a slot

1. Confirm the athlete is 13 or older.
2. Require a parent or legal guardian to initiate, purchase, and participate for ages 13–17.
3. Confirm operator capacity for the full 72-hour window before accepting payment.
4. Confirm that the public privacy and terms pages are live and that private account saving is operational.
5. Meet the customer in person, clarify the package scope and refund/cancellation terms, collect payment via a lawful approved **card-present**, cash, or settled bank-transfer method, and issue a receipt. Never collect card numbers in email, private intake, code, or case notes.
6. Verify the full **$150** was settled externally, record only the sanitized receipt reference, payment method, operator ID and timestamp, and reconcile the point-of-sale or cash ledger. Offline recording is an operator attestation; it is not a payment processor.
7. Keep online checkout disabled. The operator must not activate a premium trial just because an offline note says paid.

Operator route: `/dashboard/proof-sprint-cases`. Authenticated Clerk identity **and** an authorized operator credential/session are required.

## Intake-complete definition

The delivery clock starts only when required intake and current policy consent are complete and an operator accepts either a valid paid case or an approved complimentary case into available capacity:

- athlete/guardian account is verified;
- guardian relationship is confirmed for a minor;
- sport, position/event, graduation year, academic ranges, geography, and current proof links are supplied;
- the family has acknowledged the guided-beta and no-outcome-guarantee boundaries;
- an authorized operator has accepted the case (`operator_accepted_at`).

Record `intake_completed_at`, `consent_completed_at`, `operator_accepted_at`, and `due_at` in the case state. Calculate `due_at` as 72 hours after explicit operator acceptance, not from the payment timestamp. Require verified external receipt for paid acceptance, and preserve the complimentary path for pre-approved team cases. Send the family the due time in writing.

Operator surface: `/dashboard/proof-sprint-cases` (existing operator UI gate).

## Required delivery package

Every paid sprint must contain all six items:

1. One persistent private Athlete Graph.
2. A manually checked recruiting FitMap and shortlist.
3. A 14-day action plan.
4. A recruiting-proof and content checklist.
5. A parent summary.
6. A 20-minute review.

## Human quality check

Before marking the sprint delivered, a second pass must confirm:

- every shortlist school matches the stated sport, level, geography, and available public-source facts;
- unknown or unverified information is labeled as such;
- no school, coach, roster, scholarship, NIL, athletic, or income outcome is predicted;
- the 14-day plan names concrete owner/action/date combinations;
- the proof checklist separates missing proof from weak proof;
- the parent summary uses plain language and matches the athlete-facing package;
- all six deliverables are present and private links open under the correct account;
- the 20-minute review is scheduled or completed inside the 72-hour window.

## Customer status flow

Use one status record per paid athlete:

`reserved → paid → intake_complete → in_review → delivered → review_complete`

Also allow `cancelled` and `refunded`. Log every status change with an operator and timestamp. A comped sprint is useful for research but does not count as a paid athlete.

## Refund and delivery metrics

Until the product dashboard calculates these definitions exactly, keep a single operator-owned ledger and reconcile it daily against **in-person POS or cash records**. Do not count comped cases as paid.

- **Paid athletes:** unique athletes with settled, non-comped payment. Refunded orders remain in the paid denominator.
- **Refund rate:** refunded paid athletes ÷ paid athletes.
- **On-time delivery:** paid athletes with all six deliverables and review scheduled/completed by `due_at` ÷ paid athletes whose delivery is due.
- Any missing timestamp, incomplete deliverable, or overdue open sprint counts against on-time delivery.

Do not use the existing pilot dashboard as the price-gate source of truth while it counts comped packages as paid and lacks refund/on-time calculations.

## Price gate

Keep the public price at **$150**. Test $199 only when all conditions are simultaneously true:

- at least 25 paid athletes have reached a due date;
- refund rate is below 7%;
- on-time delivery is exactly 100%;
- no paid sprint is overdue or missing a required status timestamp.

Changing the price is a test, not a permanent expansion. Keep the original cohort and outcome data available for comparison.

## Demand evidence for the next module

Tag requests using the customer’s words. Consider one next module only when the same unmet job appears repeatedly among paid customers, affects completion or willingness to pay, and cannot be solved by improving the existing six deliverables. Record the evidence and the smallest test before building.


## Shared application access and trial activation gate

The plan code `proof_sprint_trial` and `starts_at`/`ends_at` grant window are staged in Athlete Houze code; they do not create a Vanta or NIL Roster account. No public, unauthenticated, or athlete-controlled route may issue access grants.

An authorized operator must first: (1) reconcile the $150 receipt to an accepted case, (2) check live current privacy/terms plus guardian authorization where applicable, (3) prove Vanta account access is working under the correct athlete, (4) prove NIL Roster account access is working under the correct athlete with its own consent, (5) verify private and permitted cross-source reporting, then (6) grant the 60-day premium entitlement and record the activation instant and expiry. Exact expiry removes premium authorization, not core free access or stored athlete data. No auto-renewal or automatic charge.

As of this draft, automatic Vanta/NIL Roster provisioning, fully verified round trips, and the durable activated-grant operator path are **not completed**. The candidate grant function is deliberately pure and cannot provision or bill an athlete. Do not advertise cross-app trial activation as live until those checks pass.

## Branch and rollback

Engineering preview only: `feat/offline-proof-sprint-60day-access-20261008`. No production migration, billing change, or access activation is permitted from this draft. To roll back, close the draft PR without merge; leave current production untouched.

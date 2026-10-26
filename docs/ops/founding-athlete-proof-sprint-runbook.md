# Founding Athlete Proof Sprint runbook

## Launch contract

- Free entry: Athlete Opportunity Scan, 3–5 minutes.
- First-team access: complimentary Proof Sprint using existing ownership plus `paymentStatus: comped`. Payment does not block that approved cohort.
- Planned guided service: Founding Athlete Proof Sprint, $150 one-time, collected in person. Additional consulting is $65/hour. A free scan does not create this case. Premium companion access is not active.
- Delivery promise: within 72 hours after required intake and consent are complete **and** an operator accepts the case into available capacity.
- Operating label: **guided beta**. The customer experience is partially manual and human checked.
- Do not promise scholarships, roster spots, coach contact, NIL deals, athletic improvement, or income.
- Do not add another module until repeated paid-customer evidence identifies the need.

The current self-serve scan supports football recruiting inputs. Treat other sports as manual requests and accept them only when the operator can produce a responsible FitMap.

## Before opening a slot

1. Confirm the athlete is 13 or older.
2. Require a parent or legal guardian to initiate, purchase, and participate for ages 13–17.
3. Confirm operator capacity for the full 72-hour window before accepting payment.
4. Confirm that the public privacy and terms pages are live and that private account saving is operational.
5. Use the hosted Stripe payment link only. Never collect card details in email, forms, notes, or calls.
6. In Stripe, require payer email and acceptance of the current terms. Do not ask for athlete recruiting details in Checkout.

Set `PROOF_SPRINT_CHECKOUT_URL` to an HTTPS Stripe Payment Link (`buy.stripe.com` or `checkout.stripe.com`). Invalid or missing configuration fails closed to the manual reservation path.

## Intake-complete definition

The delivery clock starts only when required intake and consent are complete and an operator accepts the complimentary team case into available capacity:

- athlete/guardian account is verified;
- guardian relationship is confirmed for a minor;
- sport, position/event, graduation year, academic ranges, geography, and current proof links are supplied;
- the family has acknowledged the guided-beta and no-outcome-guarantee boundaries;
- an authorized operator has accepted the case (`operator_accepted_at`).

Record `intake_completed_at`, `consent_completed_at`, `operator_accepted_at`, and `due_at`. Calculate `due_at` as 72 hours after operator acceptance, and only if intake and consent are already complete. Send the family the due time in writing. Do not use payment confirmation as the complimentary-case clock trigger.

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

Until the product dashboard calculates these definitions exactly, keep a single operator-owned ledger and reconcile it against Stripe daily.

- **Paid athletes:** unique athletes with settled, non-comped payment. Refunded orders remain in the paid denominator.
- **Refund rate:** refunded paid athletes ÷ paid athletes.
- **On-time delivery:** paid athletes with all six deliverables and review scheduled/completed by `due_at` ÷ paid athletes whose delivery is due.
- Any missing timestamp, incomplete deliverable, or overdue open sprint counts against on-time delivery.

Do not use the existing pilot dashboard as the price-gate source of truth while it counts comped packages as paid and lacks refund/on-time calculations.

## Price gate

Keep the public planned price at $150 in person. Test $199 only when all conditions are simultaneously true:

- at least 25 paid athletes have reached a due date;
- refund rate is below 7%;
- on-time delivery is exactly 100%;
- no paid sprint is overdue or missing a required status timestamp.

Changing the price is a test, not a permanent expansion. Keep the original cohort and outcome data available for comparison.

## Demand evidence for the next module

Tag requests using the customer’s words. Consider one next module only when the same unmet job appears repeatedly among paid customers, affects completion or willingness to pay, and cannot be solved by improving the existing six deliverables. Record the evidence and the smallest test before building.


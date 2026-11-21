# Founding Athlete Proof Sprint runbook

Field sale: [revenue-execution](./revenue-execution/README.md) holds the game-day process and the words to say. This runbook is the authority for intake, consent, payment, the 72-hour clock, and delivery. A paper note can reserve a consultation. It cannot replace a saved record, a ledger entry, or Mark delivered. Do not take payment until you can keep the 72-hour window and this procedure can record the case.

## Launch contract

- Free entry: Athlete Opportunity Scan, 3–5 minutes.
- Paid service: Founding Athlete Proof Sprint, **$149 one-time, collected in person** (cash or an in-person card reader the founder controls). Additional consulting is $65/hour. A free scan does not create a case. Premium companion access is not active.
- Cases already opened keep the price and receipt ledger recorded on that case. A later public price does not recalculate an existing balance. The prior cohort price was $150.
- **No online payment.** The website never takes card details, never sends a payment link, never charges automatically, and never activates a subscription. `PROOF_SPRINT_CHECKOUT_URL` is ignored by the app; the deploy workflow also rejects a value.
- First-team access: a complimentary team case (`paymentStatus: comped`) for an approved cohort. It is a separate access path and can never be converted into a paid case.
- Delivery promise: within 72 hours of the moment the **last** of these became true — intake complete, consent complete, (paid cases only) full in-person payment recorded, and operator acceptance into capacity. Later edits never move the clock.
- Operating label: **guided beta**. The customer experience is partially manual and human checked.
- Do not promise scholarships, roster spots, coach contact, NIL deals, athletic improvement, or income.
- Do not add another module until repeated paid-customer evidence identifies the need.

The current self-serve scan supports football recruiting inputs. Treat other sports as manual requests and accept them only when the operator can produce a responsible FitMap.

## Before opening a slot

1. Confirm the athlete is 13 or older.
2. For ages 13–17, a parent or legal guardian must initiate, pay, and participate.
3. Confirm operator capacity for the full 72-hour window before accepting payment.
4. Confirm that the public privacy and terms pages are live and that private account saving is operational.
5. Never write card numbers, bank details, account numbers, or PINs anywhere — not in email, notes, or the case page. The case page rejects long digit runs.

## Operator procedure

Use `/dashboard/proof-sprint-cases` after the operator credential unlock. Do not edit package rows in the database.

1. **Find the athlete and open the case.** Search by name. Choose *Reserved service, paid in person* or *Complimentary team case* (name the approved cohort). The access path is fixed once the case is open.
2. **Confirm eligibility and consent.** Tick the in-person check and submit. The server verifies the saved football profile, the first saved Recruiting Board, and current privacy and terms acknowledgements — from a parent or guardian when the athlete is a minor. The intake and consent times recorded on the case come from those saved records, never from the moment you click.
3. **Reserve the appointment** (paid cases). Moving it keeps the earlier time in the case history.
4. **Record the in-person payment** only after you personally confirm the money was collected: amount, date collected, general method, and your own receipt or reference number. A partial amount is recorded as a deposit; the case is not paid until the balance is recorded. Each reference can be used once across all cases.
5. **Correct a mistake** with *Correct this entry*. That appends a void with your reason; the original stays in the ledger. Then record the correct amount as a new entry.
6. **Record a refund** with its own reference and reason. The original payment stays in the ledger and the case becomes Refunded, which closes it to new work.
7. **Accept into capacity.** For a paid case the clock waits for the full payment; for a complimentary case it starts at acceptance (if intake and consent are complete).
8. **Approve the six deliverables** with the record you actually checked. A *Saved …* source is refused when that record does not exist for the athlete (for example, no Athlete Graph measurement). Use a manual evidence note and say what was checked instead. Vanta, GameSpeed, NIL Roster, and NIL Base are not integrated and are not required.
9. **Run the 20-minute review.** Record the scheduled time, then record that it was held and what it covered. The review deliverable can only be approved after it is held.
10. **Mark delivered.** Refused until all six deliverables are approved, the review is held, and (paid cases) the full payment is recorded.
11. Ask the athlete or guardian to acknowledge delivery on `/dashboard/proof-sprint`. A coach cannot record that acknowledgement.

Draft recruiting messages stay in Message Studio. Copy remains a manual family action. This procedure has no send control.

## Customer status flow

Families and operators see five service stages:

`intake → review → preparation → ready → delivered`

- **Intake:** intake, consent, payment (paid cases), or acceptance is still open. The 72-hour clock has not started.
- **Review:** the clock has started and no deliverable is approved yet.
- **Preparation:** at least one deliverable has an evidence note, and the package is not complete.
- **Ready:** all six deliverables are approved. The family has not been marked delivered.
- **Delivered:** the operator recorded delivery. An athlete or guardian can then record receipt.

The internal lifecycle is `intake_incomplete`, `awaiting_acceptance`, `awaiting_payment`, `in_review`, `ready`, `delivered`, or `refunded`.

## Revenue and delivery metrics

The operator page calculates these from the receipt ledger. Download the CSV and reconcile it against your own receipt book.

- **Paid athletes:** unique athletes whose recorded in-person payments cover the full price. Complimentary cases and deposits never count as paid.
- **Refunded customers:** athletes with a recorded refund. They remain identifiable and in the refund-rate denominator (customers with any recorded collection).
- **Net revenue:** recorded collections minus recorded refunds. Voided entries and a reused reference are not counted.
- **On-time delivery:** delivered by `due_at` ÷ (delivered on time + delivered late + open cases past due).
- Rows whose stored status shows a payment but have no receipt entry are flagged and not counted as revenue.

## Required delivery package

Every sprint must contain all six items:

1. One persistent private Athlete Graph.
2. A manually checked recruiting FitMap and shortlist.
3. A 14-day action plan built from the athlete's saved proof gaps.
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
- the 20-minute review is completed inside the 72-hour window.

## Price gate

Keep the public price at $149 in person. Do not rewrite prices already stored on open cases. Test $199 only when all conditions are simultaneously true:

- at least 25 paid athletes have reached a due date;
- refund rate is below 7%;
- on-time delivery is exactly 100%;
- no paid sprint is overdue or missing a required status timestamp.

Changing the price is a test, not a permanent expansion. Keep the original cohort and outcome data available for comparison.

## Demand evidence for the next module

Tag requests using the customer’s words. Consider one next module only when the same unmet job appears repeatedly among paid customers, affects completion or willingness to pay, and cannot be solved by improving the existing six deliverables. Record the evidence and the smallest test before building.

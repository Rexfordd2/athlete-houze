# First paid Proof Sprint — operator checklist

For the first genuine $149 Founding Athlete Proof Sprint customer. Uses only the live site, `/dashboard/proof-sprint-cases`, and your own receipt book. Full rules: `docs/ops/founding-athlete-proof-sprint-runbook.md`.

Never create a test or synthetic paid case in production. Never write card numbers, bank details, account numbers, or PINs anywhere.

## 1. Reservation

- [ ] The request arrives through **Reserve an in-person consultation** on `/proof-sprint` (opens an email to the reservation inbox).
- [ ] Reply to confirm the consultation time and place. Do not send a payment link and do not ask for recruiting details by email.
- [ ] Before confirming, check you have capacity for the full 72-hour window after acceptance.

## 2. Account, scan, and guardian consent

- [ ] The athlete (or, for ages 13–17, the parent or guardian) creates an account and completes the free Opportunity Scan at `/opportunity-scan`.
- [ ] Ages 13–17: the parent or guardian initiates, attends, and records the current privacy and terms acknowledgements in the app. Under 13: stop; the sprint is not available.
- [ ] The first Recruiting Board is saved. The case cannot pass intake without the saved football profile, the board, and current acknowledgements.

## 3. Eligibility (at the consultation)

- [ ] Check age in person and, for a minor, speak with the parent or guardian.
- [ ] On the case board: **Find athlete by name** → open the case as **Reserved service, paid in person**. The access path is fixed once opened.
- [ ] Choose the age band, tick the in-person check, and **Confirm eligibility**. Intake and consent times come from the saved records.

## 4. Assessment

- [ ] Review the saved scan, Recruiting Board, and Athlete Graph with the family.
- [ ] Note the athlete's goals and proof gaps. No promises of scholarships, roster spots, coach contact, NIL, athletic improvement, or income.

## 5. In-person payment and receipt

- [ ] Collect $149 in person (cash or your in-person card reader).
- [ ] Write a receipt in your own receipt book with a unique reference number.
- [ ] On the case: record amount, date collected, general method, and that reference. Record only after the money is in hand. Each reference can be used once.
- [ ] Partial amount: it is recorded as a deposit; the case is not paid until the balance is recorded.
- [ ] Mistake: use **Correct this entry** (appends a void with your reason), then record the correct entry.
- [ ] Confirm the ledger shows the entry as **Counted** and **Paid athletes** increments to 1.

## 6. Case acceptance

- [ ] Reserve the appointment on the case if not already set.
- [ ] **Accept into capacity.** The 72-hour clock starts at the latest of intake, consent, full payment, and acceptance. Note the due time shown.

## 7. Six deliverables

Approve each with the record you actually checked. A *Saved …* source is refused when the record doesn't exist; use a manual evidence note instead.

- [ ] Persistent private Athlete Graph
- [ ] Manually checked FitMap and shortlist (sport, level, geography, public facts; unknowns labeled)
- [ ] 14-day action plan with owner, action, and date
- [ ] Recruiting-proof and content checklist (missing proof separate from weak proof)
- [ ] Parent summary in plain language
- [ ] 20-minute review (approvable only after it is held)

## 8. 72-hour fulfillment

- [ ] Run the human quality check in the runbook before delivery.
- [ ] Record the review's scheduled time, then record it as held with what it covered.
- [ ] **Mark delivered** before the due time. It is refused until all six deliverables are approved, the review is held, and payment is complete.

## 9. Parent review

- [ ] Walk the parent or guardian through the parent summary and the 14-day plan.
- [ ] Ask the athlete or guardian to acknowledge delivery on `/dashboard/proof-sprint` (a coach cannot do this).
- [ ] Draft recruiting messages stay in Message Studio; the family copies and sends them manually.

## 10. Referral follow-up

- [ ] After acknowledgement, ask in person or by a personal reply whether they know another family who could use the sprint. Point them to `/proof-sprint`.
- [ ] Track referrals in your own notes, not in case notes. No automated messages.
- [ ] Day 14: a short personal check-in on the 14-day plan. Extra help is $65/hour consulting, offered only if asked.

## After the first sale

- [ ] Download the ledger CSV and reconcile it against your receipt book.
- [ ] Record any unmet need the customer named, in their words, for the demand log in the runbook.

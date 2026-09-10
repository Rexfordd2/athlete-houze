# Owner-led athlete pilot — three consenting athletes

**Classification:** Internal operator pack. Not a public route.  
**Prompt:** 6 — system validation and owner-led pilot preparation  
**Production origin:** https://athletehouze.com  
**Status of athlete validation:** **NOT RUN**

This pack prepares the owner to run a short independent journey with at least three consenting athletes, with parent or other support present where the athlete is 13–17. It does **not** contact anyone. It does **not** invent scores, quotes, or observations.

Do not paste names, emails, schools, draft text, or private URLs into this repository.

---

## Gate before any session

Do **not** start this pilot until all of the following are true. They are not true as of 2026-09-10 Prompt 6 close:

| Gate | Required | Prompt 6 observation |
| --- | --- | --- |
| Core authenticated journey PASS on production | Sign-in → next action → Graph facts → school-specific Intelligence → durable Studio draft → approved coach Passport, on both mobile and desktop | **FAIL** — ticket sign-in works; `/api/athlete-context` returns 401; Home has no `[data-active-athlete]` and no next-action id |
| Privacy / ownership still fail-closed | Cross-athlete denial, draft-only copy, no auto-send | Unit/contract **PASS**; live parent/coach journeys **NOT RUN** on this SHA |
| GameSpeed / Ledger | Optional. Must not be presented as Connected | **FAIL** for Connected. Keep them out of the athlete script |
| Beta freeze | `beta.athletehouze.com` unchanged | **PASS** (`f68801d`, `appMode=preview`) |

If the authenticated dashboard is still failing, use the [event demonstration fallback](../sept12-event-fallback.md) only, and label it as demonstration. Do not ask athletes to “log into their real board” until core functionality is PASS.

---

## Cohort

| Item | Rule |
| --- | --- |
| Size | At least **three** consenting athletes |
| Age 18+ | Athlete may continue without a guardian |
| Age 13–17 | Parent or guardian participates. Controlling an email is not proof of legal guardianship |
| Under 13 | Do **not** run athlete intake. Stop |
| Support roles | Parent, coach, or trainer only with the athlete’s (and guardian’s, if 13–17) consent |
| Outreach | Owner-led, off-repo. This pack does not send invitations |

Use participant codes `P1`, `P2`, `P3` in any shared note. Keep the real invite list in the owner’s private sheet.

---

## Independent athlete tasks

Ask each athlete to complete these **in their own words**, without the owner coaching the answers:

1. **Find their next action.** Point at Home (or Autopilot / Intelligence if Home matches). The athlete should be able to name the one suggested step.
2. **Explain one evidenced strength and one college-fit reason.** Strength must cite Graph or other labeled evidence. Fit reason must name a real school already on their board and the reason the product showed — not a hoped-for offer.
3. **Prepare a draft they feel comfortable reviewing.** Message Studio, one school, copy-only. They do not send. If parent review is required, stop at review.
4. **Identify a realistic next training or development action.** Planning step only. Do not treat unreviewed drills as a workout to perform.

If any task is blocked by a missing board, missing evidence, or a sign-in failure, record **blocked** on the [feedback worksheet](./feedback-worksheet.md). Do not invent a substitute answer.

---

## Session shape (owner)

Target 25–40 minutes once the dashboard journey is PASS.

1. Confirm consent, age band, and who is in the room.
2. Confirm they are on **https://athletehouze.com** (not beta).
3. Sign-in. If the athlete badge never appears, **stop** and file an incident without PII.
4. Athlete works the four tasks independently. Owner may point at the tool, not at the answer.
5. Fill the feedback worksheet immediately after. Scores are perceived clarity and confidence, not recruiting outcomes.
6. Thank them. No automated follow-up from the product.

Mobile: complete the same four tasks on a phone viewport (or the athlete’s phone). Desktop: same four tasks. If only one form factor is available, record that as a limitation — do not mark mobile or desktop PASS.

---

## What the owner must not do

- Contact people from this repository or fabricate that contact happened
- Fill worksheets with imagined athlete quotes
- Coach combine numbers, ranks, or “you look like a D1”
- Open GameSpeed or Ledger and call them Connected
- Send a draft, SMS, or email from Athlete Houze
- Use beta.athletehouze.com
- Collect under-13 athlete information
- Publish testimonials

---

## After three real sessions

Only then may Athlete validation move off **NOT RUN**. Update [system validation](../../PRODUCTION_COMPLETION_STATUS.md) with de-identified counts (how many completed each task, how many blocked). Keep names out of git.

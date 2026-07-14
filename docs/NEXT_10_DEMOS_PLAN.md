# Next 10 Demos Plan

Structured plan for the first ten founder-led demos after MVP reset. Goal: **validate demand and trust** — not inflate traction.

**Live guide:** `/demo/walkthrough`  
**Capture guide:** [DEMO_FEEDBACK_CAPTURE.md](./DEMO_FEEDBACK_CAPTURE.md)

---

## Who to demo first (recommended order)

| # | Stakeholder | Why first | Flow | Signal to collect |
| --- | --- | --- | --- | --- |
| 1 | **Parent** (founding athlete family) | Core buyer for Growth Sprint wedge | 15 min | Pain score, trust on share-safe passport, WTP for assessment |
| 2 | **Club coach** | High friction with scattered proof | 15 min | Would use passport for family updates; pilot team interest |
| 3 | **Parent** (second sport / geo) | Pattern check across personas | 8 min | Same pains as #1 or different? |
| 4 | **School AD / club director** | Institutional pilot path | 15 min | Assessment event feasibility, guardian consent workflow |
| 5 | **Sponsor** (local brand) | NIL readiness documentation | 15 min | Proof layer before campaign; trust barriers |
| 6 | **Coach** (HS staff) | Compare to #2 — school vs. club | 8 min | Recruiter map / fit doc relevance |
| 7 | **Investor** (angel / pre-seed) | Wedge + honesty test | 8 min | What proof unlocks next check; objection themes |
| 8 | **Parent** (referral) | Warm intro from #1 or #4 | 15 min | Referral quality; repeat pain score |
| 9 | **Facility / training operator** | Rex / assessment adjacency | 15 min | Event co-host interest; operator workflow fit |
| 10 | **Investor or strategic** (second opinion) | Validate #7 themes | 15 min | Consistent proof asks; intro offers |

Adjust order if you have a warm intro — **warm beats optimal sequencing**.

---

## What signal to collect (every demo)

| Signal | How | Where to record |
| --- | --- | --- |
| Pain score (1–10) | Ask directly | External CRM |
| Trust barrier | "What would make you hesitant?" | CRM notes (paraphrase) |
| WTP signal | Listen for pilot / founding package language | CRM enum field |
| Objection theme | Tag: tools, compliance, price, timing | CRM tags |
| Intro offered | Yes/no + type (athlete, school, sponsor, investor) | CRM |
| Demo data confusion | Did they think mocks were traction? | Operator notes |
| Proof gap | What evidence they need next | CRM tags |

**Do not collect:** scraped contacts, minor PII in repo, invented pipeline numbers.

---

## What counts as success

A demo is **successful for learning** if you leave with:

- Documented pain score and stakeholder type
- Clear trust barrier (even if they said no)
- Explicit next step: scheduled follow-up, intro, or polite decline
- One product insight (resonated feature or missing proof)

A demo is **successful for traction** (rare in first 10) only if:

- Explicit opt-in to pilot, assessment event, or founding package discussion
- Warm intro to decision-maker with stated purpose
- Written LOI or pilot request (store externally — not fabricated in app)

---

## What counts as a no

| Outcome | Label | Action |
| --- | --- | --- |
| "Not interested" | `declined` | Log reason; do not re-pitch same wedge for 90 days |
| "Come back with traction" | `pending` | Log proof gap; add to investor/pilot milestone list |
| No follow-up after 2 touches | `no_response` | Archive; no CRM stage inflation |
| "Looks like every other app" | `declined` | Log differentiation gap for positioning |
| Compliance hard stop | `declined` | Log barrier; consult SAFETY_AND_TRUST_RULES before retry |

**Never** mark `committed` or `loi` in CRM without documented evidence.

---

## How to update Demand Validation CRM after each demo

Surface: `/dashboard/demand-crm` (static mock) models the workflow; **real updates go in your external CRM** or `/dashboard/gtm-proof` when DB is seeded with opt-in contacts.

### Within 24 hours of each demo

1. **Create or update contact** (external CRM)
   - `source`: `demo`
   - `optInStatus`: `explicit` only if they agreed to follow-up storage
   - `categories`: match stakeholder type (parent, school coach, sponsor, etc.)
   - `isDemoSeed`: `false` for real contacts

2. **Set pipeline stage**

   | If they said… | Stage |
   | --- | --- |
   | Just learning | `awareness` |
   | Completed demo + Q&A | `discovery` |
   | Discussing pilot terms | `pilot_discussion` |
   | Sent written LOI | `loi` |
   | Signed / paid | `committed` |
   | Clear no | `churned` |

3. **Add interest tags** — e.g. `pilot`, `assessment_event`, `sponsor_readiness`, `parent_passport`

4. **Log proof metrics** (evidenced only)
   - Increment interview count only for **completed** discovery calls
   - Do not increment waitlist, LOI, or pilot counters without opt-in evidence

5. **Redact notes**
   - Paraphrase objections; no raw email/phone in repo
   - Run mental check against [DEMO_FEEDBACK_CAPTURE.md](./DEMO_FEEDBACK_CAPTURE.md) prohibited list

### If using seeded GTM proof (DB environment)

- Add contact via GTM proof workflows — manual entry with documented consent
- Label any walkthrough-only rows `isDemoSeed: true`
- Outreach drafts stay **draft-only** — never auto-send

---

## Weekly review (after demos 3, 6, and 10)

- [ ] Average pain score trend (are we talking to the right people?)
- [ ] Top 3 trust barriers — update talk track on `/demo/walkthrough` if needed
- [ ] Top 3 objections — update FOUNDER_DEMO_SCRIPT common objections
- [ ] WTP signal distribution — any `would_pay_pilot` without follow-up?
- [ ] Proof gaps — prioritize next build / evidence milestone
- [ ] Any demo data confusion incidents — tighten labeling

---

## Related docs

- [FOUNDER_DEMO_SCRIPT.md](./FOUNDER_DEMO_SCRIPT.md)
- [DEMO_FEEDBACK_CAPTURE.md](./DEMO_FEEDBACK_CAPTURE.md)
- [DEMAND_VALIDATION_CRM_PRD.md](./DEMAND_VALIDATION_CRM_PRD.md)
- [FOCUS_GROUP_RESEARCH_PLAN.md](./FOCUS_GROUP_RESEARCH_PLAN.md)

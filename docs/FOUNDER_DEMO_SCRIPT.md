# Founder Demo Script — Pitch Deck Alignment (Sprint 10)

Deck source of truth: **The AI Growth Staff for the Modern Athlete** (20 slides).

Public-safe closing line (slide 20):

> Get Better. Get Seen. Get Followed. Get Recruiting-Ready. Get Opportunity-Ready.

Do **not** use "Get Recruited" in public app or docs copy.

---

## Slide 1 — Open `/demo`

**Say:** "Athlete Houze is the AI Growth Staff for the Modern Athlete."

**Show:** `/demo` headline, subheadline, proof line, trust line, moat line.

**Transition:** "Before the product tour, here is why this system exists."

---

## Slides 2–5 — Why the System Exists

### Slide 2 — Athletes Are Training Hard But Most Are Still Invisible

**Say:** "Athletes train hard but remain invisible. Highlights scatter across apps, DMs, and static profiles."

**Do not say:** guaranteed visibility, guaranteed recruiting, guaranteed followers.

### Slide 3 — Families Do Not Want Another Profile — They Want Momentum

**Say:** "Families do not need another static profile. They need momentum — proof, next steps, and clarity."

**Reference:** `docs/BUYER_ONE_PAGER.md` (Parent persona).

### Slide 4 — Focus on Training — Athlete Houze Runs the Growth Engine

**Say:** "The athlete focuses on training. Athlete Houze runs the growth engine around them."

**Show:** `/demo` positioning block.

### Slide 5 — Effort Becomes Proof — Proof Becomes Trust — Trust Becomes Opportunity

**Say:** "Effort becomes proof. Proof becomes trust. Trust becomes opportunity."

**Transition:** "Now let me show where the agents and proof live in the app."

---

## Slides 6–14 — App Walkthrough

| Slide | Title | Route | What to Show |
|-------|-------|-------|--------------|
| 6 | Every Place Work Exists, Athlete Houze Adds an Agent | `/dashboard` | Command center, AI Growth Staff orchestration, agent runs |
| 7 | Athletes Should Know Exactly What to Train… | `/dashboard` | Today's missions, autopilot plan, assessment context |
| 8 | Recruiting Should Be Based on Fit, Not Hope | `/dashboard/passport` | School-fit cards, proof cards — fit documentation, not guarantees |
| 9 | The Athlete Trains — Athlete Houze Turns the Work Into Content | `/dashboard` | Autopilot actions, content drafts, review queue |
| 10 | Posting Is Not Enough — Athletes Need Distribution | `/dashboard` | Notification drafts (draft-only) |
| 11 | Social Media Creates Attention — NILRoster Converts It | `/dashboard/passport` | Share links, sponsor readiness path |
| 12 | Sponsors Need More Than Access — They Need Reliability | `/dashboard/pilot-proof` | Sponsor readiness records, funnel |
| 13 | Alumni Should Be a Growth Channel… | `/dashboard` | Alumni impact unlock panel |
| 14 | One System, Multiple Stakeholders, Shared Momentum | `/dashboard` | Parent review queue, multi-stakeholder surfaces |

**Optional deep routes:**

- `/dashboard/pilot-proof` — cohort wedge, founding packages
- `/dashboard/gtm-proof` — discovery interviews, pipeline (evidenced only)
- `/passport/share/[token]` — public share-safe passport view
- `/dashboard/demo` — demo readiness checks before live sessions

---

## Slides 15–16 — Pilot / Revenue Wedge

### Slide 15 — Athlete Houze Monetizes the Growth Engine

**Route:** `/dashboard/pilot-proof`

**Say:** "Revenue starts with assessments, founding athlete packages, pilot cohorts, and sponsor-readiness — recorded only when evidenced in the app."

**Do not say:** guaranteed revenue, guaranteed sponsor money.

### Slide 16 — Start Narrow — Prove the Growth Sprint — Expand the Ecosystem

**Route:** `/dashboard/pilot-proof` and `/dashboard/gtm-proof`

**Say:** "We start narrow with the Growth Sprint, prove the wedge, then expand stakeholder by stakeholder."

---

## Slides 17–18 — Safety / Claims Discipline

### Slide 17 — We Operate Around Minors, Money, Schools, Sponsors, and Claims

**Route:** `/dashboard/demo` (readiness checks) + `docs/SAFETY_CLAIMS.md`

**Say:** "Every external-facing surface goes through review. Demo mode is draft-only."

### Slide 18 — The Guarantee Is Momentum, Not Magic

**Route:** `/demo` trust line

**Say:** "Momentum, not magic. We organize proof and readiness — we do not promise outcomes."

---

## Slide 19 — Athlete Graph Moat

**Route:** `/dashboard` (Athlete Graph summary)

**Say:** "The moat is the Athlete Graph — training signals, proof, momentum, and stakeholder context that compounds."

**Do not say:** guaranteed network effects or guaranteed recruiting from graph density.

---

## Slide 20 — Close (Public-Safe)

**Say:**

> Get Better. Get Seen. Get Followed. Get Recruiting-Ready. Get Opportunity-Ready.

**Route:** `/demo` closing footer

**CTA:** `/investor-package` for deck-aligned investor narrative; `/dashboard/demo` for operator prep.

---

## Pre-Demo Checklist

1. Run demo readiness checks at `/dashboard/demo`
2. Confirm demo mutations policy for the environment
3. Review `docs/SAFETY_CLAIMS.md` — no banned guarantee language
4. Use audience-specific talk tracks from `getDemoScript()` when needed

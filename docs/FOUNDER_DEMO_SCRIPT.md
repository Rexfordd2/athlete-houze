# Founder Demo Script

Controlled demo walkthrough for the Athlete Houze MVP. **No new product features** — this is a founder-led narrative layer over existing routes.

**Live guide:** `/demo/walkthrough` (read-only, no submissions)  
**Deck source of truth:** *The AI Growth Staff for the Modern Athlete* (20 slides)

Public-safe closing line:

> Get Better. Get Seen. Get Followed. Get Recruiting-Ready. Get Opportunity-Ready.

Do **not** use "Get Recruited" in public app or docs copy.

Label all seeded data: **Demo Walkthrough Data (Not Real Traction)**.

---

## Pre-demo checklist (15 minutes before)

- [ ] Open `/demo/walkthrough` — confirm audience, flow, and safety reminders
- [ ] Run `npm run launch:check` or confirm CI passed on deploy commit
- [ ] Confirm `SITE_URL` matches the live URL guests will use
- [ ] If using DB routes: confirm `DATABASE_URL` + seed; prefer `APP_ENV=demo_readonly`
- [ ] Open `/demo` — verify thesis headline and trust line
- [ ] Open `/investor-package` — verify demo data labeled "Not Real Traction"
- [ ] Hit `/api/healthz` — `ok: true`, no secrets in JSON
- [ ] Close unrelated tabs; disable notifications

---

## Route order

### 8-minute flow (teaser)

| Min | Route | Focus |
| --- | --- | --- |
| 0–2 | `/demo` | Thesis: AI Growth Staff; athlete trains / Houze runs growth engine |
| 2–4 | `/dashboard/passport` | Effort → proof → share-safe passport (static mock works without DB) |
| 4–6 | `/investor-package` | Built vs walkthrough vs not yet proven |
| 6–8 | Q&A | Objections + closing questions |

**Optional if DB available:** swap minute 2–4 for `/dashboard` command center, then passport.

### 15-minute flow (full walkthrough)

| Min | Route | Focus |
| --- | --- | --- |
| 0–2 | `/demo` | Hook — momentum, not magic; Athlete Graph moat |
| 2–4 | `/dashboard` | Command center — missions, momentum, AI Growth Staff (DB) |
| 4–6 | `/dashboard/passport` | Proof layer — passport, readiness, share-safe review |
| 6–7 | `/dashboard/recruiter-map` | Fit documentation — opt-in contact rules (static mock) |
| 7–9 | `/dashboard/pilot-proof` | Founding athlete wedge — assessment, packages (DB) |
| 9–11 | `/dashboard/gtm-proof` | Discovery, pipeline — draft-only outreach (DB) |
| 11–12 | `/founder/demand-crm` | Opt-in demand validation mock (founder/internal — optional) |
| 12–14 | `/investor-package` | Honest proof package |
| 14–15 | Q&A | Closing questions + next steps |

**Optional operator stop:** `/dashboard/demo` for readiness checks (DB) or `/dashboard/deployment` for env blockers.

### DB-backed deep sequence (operator / seeded environment)

When database is seeded, use the canonical 7-step sequence from `DEMO_ROUTE_MAP`:

1. `/dashboard` — Command Center
2. `/dashboard` — AI Growth Staff (scroll to orchestration)
3. `/dashboard/passport` — Athlete Passport
4. `/dashboard/pilot-proof` — Pilot Proof
5. `/dashboard/gtm-proof` — GTM Proof
6. `/passport/share/[token]` — Public share (if published)
7. `/dev/health` — System health (optional)

---

## What to say (all audiences)

- "The athlete trains. Athlete Houze runs the growth engine."
- "Effort becomes proof. Proof becomes trust. Trust becomes opportunity."
- "We guarantee momentum, not magic — no scholarship or NIL outcome promises."
- "Demo-seeded data is labeled walkthrough-only — not real traction."
- "The moat is the Athlete Graph — connected proof that compounds."
- "Outreach and notifications are drafts for human review — not auto-sent."

## What not to say

- Do not promise scholarships, NIL deals, followers, or revenue outcomes.
- Do not claim NCAA approval or compliance guarantees.
- Do not present demo-seeded metrics as live customer traction.
- Do not share `DATABASE_URL`, API keys, or internal review notes.
- Do not quote raw contact emails or phone numbers from the dashboard.
- Do not claim production-ready auth, payments, email, SMS, or live AI in MVP.
- Do not invent LOIs, pilot commitments, or investor traction.

---

## Parent version

**Open:** "We help your athlete develop, organize proof, and understand next steps — without hype."

**Route emphasis:** `/demo` → `/dashboard/passport` → parent review queue on `/dashboard` (if DB) → `/investor-package` safety section.

**Say:**

- "Families do not need another static profile. They need momentum — proof, next steps, and clarity."
- "You stay in control of what gets shared. Share-safe review before anything goes external."
- "This is structure and visibility for your family — not recruiting guarantees."

**Do not say:** guaranteed scholarship, guaranteed recruiting, guaranteed followers.

**Closing questions:**

- "Would you trust this with your athlete's development workflow?"
- "What proof would you need before a founding athlete assessment?"
- "Who else in your family or program should see this?"

---

## Coach version

**Open:** "This gives structure around development, visibility, documentation, and family communication."

**Route emphasis:** `/dashboard/passport` → `/dashboard/recruiter-map` → `/dashboard/pilot-proof` (cohort tools).

**Say:**

- "Structured development view instead of scattered highlights."
- "Passport and assessment report for documentation — fit, not hope."
- "Better structure for development conversations with families."

**Do not say:** guaranteed offers, guaranteed recruiting results.

**Closing questions:**

- "Would this reduce back-and-forth with parents about progress and proof?"
- "Would you pilot with one athlete or one team this season?"
- "What would your AD or club director need to see?"

---

## Sponsor version

**Open:** "This creates a safer way to understand athlete fit, proof, and campaign readiness."

**Route emphasis:** `/dashboard/passport` (sponsor readiness) → `/dashboard/pilot-proof` (funnel) → `/dashboard/gtm-proof` (pipeline drafts).

**Say:**

- "Evaluate fit and proof before committing — drafts and review, not auto-send."
- "Sponsor readiness records — brand-safe athlete profiles."
- "No invented revenue or follower guarantees."

**Do not say:** guaranteed deals, guaranteed ROI, guaranteed follower growth.

**Closing questions:**

- "What proof layer would your brand team need before a pilot campaign?"
- "Would you intro a brand contact for a discovery conversation?"
- "What would make you say no — trust, compliance, or timing?"

---

## School / club / facility version

**Open:** "This gives your program structure around development, visibility, documentation, and family communication."

**Route emphasis:** `/dashboard/passport` → `/dashboard/recruiter-map` → `/dashboard/pilot-proof` (assessment events).

**Say:**

- "Athlete development operating system for your program — not another siloed app."
- "Documentation and proof for family and stakeholder communication."
- "Pilot cohort tools for assessment events — evidenced only."

**Do not say:** guaranteed enrollment, guaranteed recruiting placement.

**Closing questions:**

- "Would an assessment event with 10–20 athletes be feasible this season?"
- "Who owns athlete development technology decisions at your school or club?"
- "What compliance or guardian-consent workflow would you require?"

---

## Investor version

**Open:** "This proves the wedge: athlete assessment, passport, proof, pilot traction, and GTM pipeline."

**Route emphasis:** 8-minute or 15-minute flow ending at `/investor-package`.

**Say:**

- "Command center → AI Growth Staff orchestration → passport proof → pilot wedge → GTM pipeline."
- "We track what is proven vs. not proven yet. No fabricated traction metrics."
- "Revenue starts with assessments and founding packages — evidenced only."
- "The moat is the Athlete Graph."

**Do not say:** guaranteed market outcomes, invented ARR, fake LOI counts.

**Closing questions:**

- "What proof milestone would unlock your next conversation — pilots, LOIs, or paid founding packages?"
- "Who else in your network should see the wedge?"
- "What would make this a clear no for your thesis?"

---

## Common objections

| They say | You respond |
| --- | --- |
| "My athlete already has Hudl / MaxPreps / social." | "Those store highlights. We organize development, proof, and next steps into one share-safe system." |
| "Will this get my kid recruited?" | "We do not guarantee recruiting results. We help athletes build documented proof evaluators can trust." |
| "Is this NCAA compliant?" | "We do not claim NCAA approval. We focus on structure, documentation, and human review." |
| "Why pay before traction?" | "Founding packages start with assessment and proof. We show built vs. validated — no invented metrics." |
| "We already use a team app." | "Team apps manage schedules. We run the growth engine — missions, proof, and stakeholder documentation." |

Full list: `/demo/walkthrough` or `docs/DEMO_FEEDBACK_CAPTURE.md`.

---

## Closing questions (pick 1–2)

1. If we solved [their top pain] in 90 days, would you pilot with one athlete or program?
2. Who else should see this — parent, AD, sponsor, or investor intro?
3. What would you need in 30 days to move from interest to commitment?
4. Is there a season window that makes timing work?
5. Can we schedule a 20-minute follow-up to review proof milestones?

---

## Pitch deck alignment (slides 1–20)

| Slide | Title | Route |
| --- | --- | --- |
| 1 | Open | `/demo` |
| 2–5 | Why the system exists | `/demo` positioning |
| 6–14 | App walkthrough | `/dashboard`, `/dashboard/passport`, `/dashboard/pilot-proof` |
| 15–16 | Pilot / revenue wedge | `/dashboard/pilot-proof`, `/dashboard/gtm-proof` |
| 17–18 | Safety / claims discipline | `/demo/walkthrough`, `docs/SAFETY_AND_TRUST_RULES.md` |
| 19 | Athlete Graph moat | `/dashboard` |
| 20 | Close | `/demo`, `/investor-package` |

---

## Related docs

- [DEMO_FEEDBACK_CAPTURE.md](./DEMO_FEEDBACK_CAPTURE.md) — post-demo fields and privacy
- [NEXT_10_DEMOS_PLAN.md](./NEXT_10_DEMOS_PLAN.md) — who to demo first, success criteria
- [DEMO_RUNBOOK.md](./DEMO_RUNBOOK.md) — environment and readonly setup
- [FIRST_DEMO_CALL_CHECKLIST.md](./FIRST_DEMO_CALL_CHECKLIST.md) — pre-call checks
- [SAFETY_AND_TRUST_RULES.md](./SAFETY_AND_TRUST_RULES.md) — banned claims

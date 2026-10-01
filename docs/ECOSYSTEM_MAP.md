# Ecosystem Map — Athlete Houze

Canonical map of all brands, modules, stakeholders, and athlete types. Separates **MVP**, **near-term**, and **future-state** so presentations never confuse vision with what is live today.

**Live mockup route:** `/ecosystem-demo` (static, public-safe, `noindex`)

---

## Product thesis

Athlete Houze is the **AI Growth Staff for the modern athlete**.

The athlete trains. Athlete Houze runs the growth engine around them.

**Effort becomes proof. Proof becomes trust. Trust becomes opportunity.**

**The guarantee is momentum, not magic.**

---

## Full ecosystem loop

```
Train → Analyze → Prescribe → Capture → Create → Distribute → Recruit/Fit → Campaign/Sponsor Readiness → Rewards/Opportunities → Improve
```

| Stage | What happens | Example modules |
|-------|--------------|-----------------|
| Train | Physical and skill development | Monster Mastery, GameSpeed |
| Analyze | Movement, performance, fit signals | Vanta, Athlete Graph |
| Prescribe | Missions, plans, next steps | Command Center, Autopilot |
| Capture | Proof cards, assessments, snapshots | Vanta, Passport |
| Create | Content, story, media | Iron Grid, Secrets to Athleticism AI |
| Distribute | Outreach drafts, visibility | Command Center (draft-only in MVP) |
| Recruit/Fit | School-fit, recruiter intelligence | Recruiting Board, Recruiting FitMap (guided / beta), NILRoster |
| Campaign/Sponsor Readiness | Sponsor-fit, deal documentation | Pilot Proof, NIL Base |
| Rewards/Opportunities | Credits, alumni, wallet | Houze Wallet, Alumni Impact |
| Improve | Momentum feedback into next cycle | Momentum Scores, Athlete Graph |

---

## Module map by phase

### MVP (live or demo today)

| Module | Role | Route / surface |
|--------|------|-----------------|
| Athlete Houze Command Center | Central OS and AI Growth Staff layer | `/dashboard` |
| Athlete Graph | Connected context across training, proof, stakeholders | `/dashboard` (data layer) |
| Momentum Scores | Documented activity signals | `/dashboard` |
| Autopilot Plan | Today's missions and agent recommendations | `/dashboard` |
| Athlete Passport | Readiness, proof cards, share links | `/dashboard/passport`, `/passport/share/[token]` |
| Athlete Opportunity Profile | Identity, brand, fit signals | `/dashboard/profile` |
| Football Recruiter Map | Recruiting pipeline, fit tiers, outreach drafts | `/dashboard/recruiter-map` → `/dashboard/recruiting-board` |
| Recruiting FitMap | Guided / beta school-fit planning aid from the current board. Not a live prediction workflow. | `/dashboard/recruiting-fitmap` |
| Football Opportunity Graph | Source-linked pathway database — college, HS, youth/flag, adult/rec, semi-pro, pro/dev, international | `/dashboard/recruiter-map` (mock) |
| Recruiter Contact Engine | Public-source contacts and opportunity routing | `/dashboard/recruiter-map` (mock) |
| Coach Outreach Drafts | Draft-only individual outreach — human-reviewed | `/dashboard/recruiter-map` (mock) |
| Pilot Proof | Assessment → passport → sponsor readiness funnel | `/dashboard/pilot-proof` |
| GTM Proof | Discovery, pipeline, commitments | `/dashboard/gtm-proof` |
| Demo Hub | Public-safe founder entry | `/demo` |
| Investor Package | Deck-aligned proof summary | `/investor-package` |
| Deployment Readiness | Operator diagnostics | `/dashboard/deployment` |
| Ecosystem Vision Mockup | Static future-state walkthrough | `/ecosystem-demo` |

### Near-term (next builds)

| Module | Role |
|--------|------|
| Football Recruiter Map | Public institutional contact intelligence — football first |
| Multi-Sport Contact Config | Sport expansion framework for recruiter map |
| Role-specific dashboards | Parent, coach, sponsor views |
| Onboarding flows | Athlete and family setup |
| Assessment events | In-person proof capture workflows |
| Richer opportunity profiles | Extended NILRoster-style identity |

### Future-state (vision)

| Module | Role |
|--------|------|
| Monster Mastery | Live physical training and performance planning |
| Vanta | Movement capture, assessments, video proof, leaderboards |
| GameSpeed | Reaction, perception, game-time readiness |
| Secrets to Athleticism AI | Athletic IQ and movement education |
| Rex Recovery Network | Recovery support and return-to-training organization |
| NILRoster / NIL Monster | Public athlete identity and recruiting-readiness profiles |
| NIL Base | School/org/sponsor NIL operations |
| Iron Grid / The Grid Iron | Storytelling and athlete media network |
| Alumni Impact Network | Community backers and funding pathways |
| Houze Wallet | Rewards, credits, participation tracking |
| FitMap | Program and school fit intelligence |
| Recruiter Map (full) | Multi-sport contact intelligence at scale |

### Near-term / founder-internal

| Module | Role | Route / surface |
|--------|------|-----------------|
| Demand Validation CRM | Founder/operator opt-in contact sheets — **not athlete-facing** | `/founder/demand-crm` |

---

## How modules connect

```mermaid
flowchart TB
  subgraph core [MVP Core]
    CC[CommandCenter]
    AG[AthleteGraph]
    MS[MomentumScores]
    AP[AutopilotPlan]
    PP[AthletePassport]
  end

  subgraph proof [Proof Layers]
    Pilot[PilotProof]
    GTM[GTMProof]
    Share[PublicShare]
  end

  subgraph vision [Future-State]
    MM[MonsterMastery]
    Vanta[Vanta]
    GS[GameSpeed]
    NIL[NILRoster]
    IG[IronGrid]
    Rex[RexRecovery]
    RM[RecruiterMap]
  end

  CC --> AG
  AG --> MS
  MS --> AP
  AP --> PP
  PP --> Share
  PP --> Pilot
  GTM --> Pilot
  CC -.-> MM
  CC -.-> Vanta
  CC -.-> NIL
  PP -.-> RM
  PP -.-> IG
```

**Command Center** orchestrates reads/writes across the Athlete Graph, drives Momentum Scores and Autopilot actions, and surfaces Passport and proof layers. Future modules feed proof into the graph; MVP mocks show the connections without live integrations.

---

## Stakeholder map

| Stakeholder | Primary value | MVP touchpoints |
|-------------|---------------|-----------------|
| **Athlete** | Clear missions, organized proof, recruiting/sponsor readiness docs | `/dashboard`, `/dashboard/passport` |
| **Parent / guardian** | Growth path clarity, share-safe views | `/passport/share/[token]` (parent audience) |
| **School / club coach** | Development context, documentation | `/passport/share/[token]` (coach audience) |
| **Performance staff** | Training and assessment signals | Passport proof cards, momentum |
| **Athletic trainer / PT / recovery** | Return-to-training organization | Rex Recovery (future); readiness notes in passport |
| **Sponsor / partner** | Fit, proof, campaign-readiness | `/passport/share/[token]` (sponsor), pilot proof |
| **Alumni / donor** | Measurable athlete support | Alumni Impact (future) |
| **School / org operator** | Structured development layer | GTM proof, pilot proof |
| **NIL operator** | Deal documentation, readiness | NIL Base (future), profile |
| **Investor** | Wedge proof and pipeline evidence | `/investor-package`, GTM/pilot proof |
| **Founder / operator** | Demo ops, demand validation | `/demo`, `/dashboard/demo`, deployment |

---

## Athlete type map

Nine athlete types in `/ecosystem-demo`. All journeys are illustrative — not live workflows or outcome promises.

### A. Youth Foundation Athlete (ages ~8–13)

**Problem:** Coordination, confidence, movement literacy, parent guidance.

**Modules:** GameSpeed, Vanta, Secrets to Athleticism AI, Rex Recovery, Command Center

**Outputs:** Parent progress view, basic graph profile, movement snapshot, habit summary

### B. High School Recruit

**Problem:** Training structure, proof, recruiting-readiness, highlight organization.

**Modules:** Monster Mastery, Vanta, NILRoster, Command Center, Iron Grid

**Outputs:** Performance proof cards, recruiting board view, coach-ready profile

### C. Under-Recruited / Late-Bloomer

**Problem:** Visibility, proof, positioning, development narrative.

**Modules:** Vanta, NILRoster, Iron Grid, Command Center, Monster Mastery

**Outputs:** Momentum trend, before/after proof, school-fit map

### D. Club / Travel Team Athlete

**Problem:** Tournament proof, film organization, parent communication, exposure.

**Modules:** Vanta, NILRoster, Iron Grid, Command Center, Monster Mastery

**Outputs:** Tournament content package, athlete passport, team momentum report

### E. College NIL Athlete

**Problem:** Personal brand, sponsor-readiness, content distribution, deal documentation.

**Modules:** NILRoster, NIL Base, Iron Grid, Houze Wallet, Command Center

**Outputs:** Media kit, sponsor-fit scorecard, campaign proof package

### F. Transfer Portal / College Fit

**Problem:** Fit analysis, proof organization, coach communication, decision clarity.

**Modules:** NILRoster, Vanta, Command Center, Monster Mastery

**Outputs:** Fit map, performance proof bundle, outreach draft support

### G. Female / Non-Revenue Sport Athlete

**Problem:** Visibility, brand positioning, sponsor storytelling beyond mainstream media.

**Modules:** NILRoster, Iron Grid, Alumni Impact, Command Center

**Outputs:** Athlete story package, sponsor-fit map, community campaign brief

### H. Injured / Comeback Athlete

**Problem:** Safe progress tracking, return-to-training organization, confidence.

**Modules:** Rex Recovery, Vanta, Monster Mastery, Command Center, Iron Grid

**Language:** Use "recovery support" and "return-to-training organization" — not injury prevention or medical rehab claims.

**Outputs:** Return-to-training log, movement timeline, comeback story draft

### I. Post-College / Pro Hopeful

**Problem:** Performance proof, exposure, brand, tryout readiness.

**Modules:** Vanta, NILRoster, Iron Grid, Command Center, Houze Wallet

**Outputs:** Testing proof package, professional media kit, opportunity pipeline view

---

## Use case matrix

The `/ecosystem-demo` matrix shows **21 use cases** across **9 athlete types**. A checkmark means the capability is relevant for that type. This is a **planning tool** — not a feature checklist or delivery commitment.

---

## Presenting the ecosystem mockup

### Recommended route order

1. `/demo` — Start at demo hub; open ecosystem mockup
2. `#hero` — Thesis: "The AI Growth Staff for the Modern Athlete"
3. `#ecosystem-map` — All brand modules and status labels
4. `#athlete-types` — Pick 2–3 types for your audience
5. `#use-case-matrix` — Breadth across types
6. `#journey` — Core loop
7. `#stakeholders` — Value per stakeholder
8. `#now-vs-future` — MVP vs roadmap
9. `#end-goal` — "Momentum, not magic."

### Follow-up questions for viewers

1. Which athlete type best matches your program or family?
2. Which module would create the most immediate value?
3. What proof would you need before piloting with real athletes?
4. Who are the key stakeholders on your side?
5. What does "recruiting-ready" or "sponsor-ready" mean in your context — without outcome guarantees?

### What the mockup is not

- A live product workflow
- Real traction, customer data, or performance metrics
- A promise of recruiting, NIL, sponsor, or follower outcomes
- Medical, compliance, or NCAA certification claims

Every section is labeled: **Future-State Mockup — Not a Live Product Workflow**.

---

## Safety language

See [SAFETY_AND_TRUST_RULES.md](./SAFETY_AND_TRUST_RULES.md). Prefer: momentum, readiness, visibility, proof, fit, opportunity-readiness, recruiting-ready, sponsor-ready.

---

## Related documentation

- [MVP_PHASE_PRD.md](./MVP_PHASE_PRD.md) — MVP scope and acceptance criteria
- [BUILD_ORDER.md](./BUILD_ORDER.md) — implementation sequence
- [RECRUITER_MAP_PRD.md](./RECRUITER_MAP_PRD.md) — contact intelligence spec
- [DEMAND_VALIDATION_CRM_PRD.md](./DEMAND_VALIDATION_CRM_PRD.md) — demand validation CRM

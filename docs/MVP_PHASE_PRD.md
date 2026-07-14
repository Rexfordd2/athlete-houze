# MVP Phase PRD — Athlete Houze

## Product thesis

Athlete Houze is the **AI Growth Staff for the modern athlete**.

The athlete trains. Athlete Houze runs the growth engine around them — organizing proof, readiness, visibility, and opportunity documentation so families, coaches, sponsors, and evaluators can understand momentum without hype.

**The MVP is not the full ecosystem.** It proves one narrow athlete growth workflow while showing the full future-state ecosystem through a static mockup.

**Trust promise:** Momentum, not magic.

**Moat:** The Athlete Graph — connected training signals, proof, momentum scores, and stakeholder context that compounds over time.

**Wedge:** Start narrow — prove the Growth Sprint — expand the ecosystem.

---

## The problem

Athletes train hard but remain invisible. Scattered highlights, static profiles, and disconnected tools do not create momentum families or evaluators can trust.

Families do not need another static profile. They need organized proof, clear next steps, and opportunity-readiness signals they can understand.

---

## Core loop

```
Train → Analyze → Prescribe → Capture → Create → Distribute → Recruit/Fit → Campaign/Sponsor Readiness → Rewards/Opportunities → Improve
```

The MVP demonstrates a slice of this loop: **assess → document → prove → share → validate demand**.

---

## User roles

| Role | Primary need in MVP |
|------|---------------------|
| **Athlete** | Know what to work on, how to prove progress, and how to become easier to evaluate |
| **Parent / guardian** | Clear growth path, share-safe proof, no outcome hype |
| **School / club coach** | Development context, documentation, family communication support |
| **Performance staff** | Training signals, assessment proof, return-to-training organization |
| **Sponsor / partner** | Fit, proof, campaign-readiness documentation — not deal guarantees |
| **Operator / founder** | Run demos, record demand signals, manage pilot proof |
| **Investor** | See wedge proof: assessment → passport → pilot → GTM pipeline |

---

## MVP modules

### Functional modules (prove the workflow)

| # | Module | Purpose | Route / status |
|---|--------|---------|----------------|
| 1 | **Athlete Opportunity Profile** | Structured athlete identity, brand, social, sponsor/recruiting fit | `/dashboard/profile` — exists; extend in BUILD_ORDER step 4 |
| 2 | **Athlete Passport** | Readiness score, proof cards, assessment report, publish/share | `/dashboard/passport` — exists |
| 3 | **Athlete Graph** | Connected training, proof, and stakeholder context | Data in `/dashboard` — mock object refinement in step 5 |
| 4 | **Momentum Scores** | Documented activity signals, not outcome predictions | `/dashboard` — exists; refine in step 6 |
| 5 | **Autopilot Plan** | Today's missions, AI Growth Staff recommendations, draft actions | `/dashboard` — exists; refine in step 7 |
| 6 | **Parent / coach / sponsor-readable proof** | Audience-specific share views | `/passport/share/[token]` — exists |
| 7 | **Football Recruiter Map / Contact Intelligence** | Public institutional contact reference, opportunity graph, outreach drafts — football first | `/dashboard/recruiter-map` |
| 8 | **Multi-Sport Contact Expansion Framework** | Sport config layer for recruiter map expansion | Planned config — step 10 |

### Founder / internal (not athlete-facing MVP)

| Module | Purpose | Route |
|--------|---------|-------|
| **Demand Validation CRM** | Opt-in contact sheets for partner/pilot interest — founder/operator only | `/founder/demand-crm` (redirect from legacy `/dashboard/demand-crm`) |

### Presentation / proof modules (show the vision and traction)

| # | Module | Purpose | Route / status |
|---|--------|---------|----------------|
| 10 | **Public-safe Demo Hub** | Founder-led entry point into the wedge | `/demo` — exists; homepage shell in step 2 |
| 11 | **Investor Package** | Deck-aligned proof with live DB summary when available | `/investor-package` — exists |
| 12 | **Pilot Proof Dashboard** | Assessment → passport → momentum → sponsor readiness funnel | `/dashboard/pilot-proof` — exists |
| 13 | **GTM Proof Dashboard** | Discovery interviews, partner pipeline, commitments | `/dashboard/gtm-proof` — exists |
| 14 | **Deployment Readiness** | Runtime/env/smoke diagnostics for operators | `/dashboard/deployment` — exists |
| 15 | **Static Ecosystem Vision Mockup** | Future-state modules, athlete types, stakeholders | `/ecosystem-demo` — exists |

### End-state ecosystem modules (vision only in MVP)

Shown in `/ecosystem-demo` and documented in [ECOSYSTEM_MAP.md](./ECOSYSTEM_MAP.md):

Athlete Houze Command Center, Monster Mastery, Vanta, GameSpeed, Secrets to Athleticism AI, Rex Recovery Network, NILRoster / NIL Monster, NIL Base, Iron Grid / The Grid Iron, Alumni Impact Network, Houze Wallet, FitMap, Recruiter Map, Demand Validation CRM.

---

## Non-goals (MVP)

Do **not** implement in this phase:

- Real scraping or automated data collection
- Real outreach sending (email, SMS, DMs)
- Real email automation or coach spam
- Payment rails or NIL payment rails
- Legal / compliance advice engine
- Scraping private minor contact data
- Scraping parent phone numbers or social DMs
- Anything requiring live third-party credentials
- Production auth, production CRM, or NCAA/compliance certifications

Demo mode keeps mutations, outreach, and notifications **draft-only** with human review gates.

---

## Safety and trust rules

Use allowed language: momentum, readiness, visibility, proof, fit, opportunity-readiness, recruiting-ready, sponsor-ready, recovery support, return-to-training organization.

Full rules: [SAFETY_AND_TRUST_RULES.md](./SAFETY_AND_TRUST_RULES.md).

### Banned claims

Do not say or imply:

- Guaranteed scholarship
- Guaranteed recruiting result
- Guaranteed NIL deal
- Guaranteed sponsor money
- Guaranteed followers
- Guaranteed offer
- NCAA approved
- Compliance guaranteed
- Injury proof
- Prevents injury
- Medical, legal, or financial advice or guarantees

**Public-safe closing line:**

> Get Better. Get Seen. Get Followed. Get Recruiting-Ready. Get Opportunity-Ready.

Do not use "Get Recruited" on public pages, share links, or buyer-facing docs.

---

## Build order

See [BUILD_ORDER.md](./BUILD_ORDER.md) for the 14-step implementation sequence.

---

## Acceptance criteria

### Docs and positioning

- [ ] All 8 canonical docs exist and cross-link correctly
- [ ] README reflects MVP direction, not Virtual Performance Campus lead
- [ ] Superseded sprint docs removed; operational docs retained
- [ ] No banned claims in new documentation copy

### Demo safety

- [ ] MVP routes documented as public-safe and demo-readonly where applicable
- [ ] Share links show only published, approved passport content
- [ ] Demo-seeded pilot/GTM data labeled as demonstration data, not real traction

### Quality gates

- [ ] `npm run lint` passes
- [ ] `npm run typecheck` passes
- [ ] `npm run test` passes
- [ ] `npm run build` passes

### Deployment (unchanged infra)

- [ ] OpenNext/Cloudflare config preserved
- [ ] Smoke scripts (`deployment:smoke`, `demo:smoke`, `predeploy:check`) still runnable
- [ ] Custom domain DNS warning documented (see [DEPLOYMENT.md](../DEPLOYMENT.md))

### Future steps (post-docs)

- [ ] Homepage (`/`) replaced with MVP Demo Hub shell (BUILD_ORDER step 2)
- [ ] Campus/3D/HUD marketing components removed
- [ ] Recruiter Map mock route added per [RECRUITER_MAP_PRD.md](./RECRUITER_MAP_PRD.md)

---

## Related documentation

- [ECOSYSTEM_MAP.md](./ECOSYSTEM_MAP.md) — brands, modules, stakeholder and athlete maps
- [RECRUITER_MAP_PRD.md](./RECRUITER_MAP_PRD.md) — contact intelligence spec
- [DEMAND_VALIDATION_CRM_PRD.md](./DEMAND_VALIDATION_CRM_PRD.md) — demand validation contact sheets
- [FOCUS_GROUP_RESEARCH_PLAN.md](./FOCUS_GROUP_RESEARCH_PLAN.md) — field research plan
- [CURSOR_HANDOFF.md](./CURSOR_HANDOFF.md) — session handoff and route map

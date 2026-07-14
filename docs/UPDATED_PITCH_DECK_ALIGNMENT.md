# Updated Pitch Deck Alignment — Sprint 10

**Deck title:** The AI Growth Staff for the Modern Athlete

**Public-safe closing:** Get Better. Get Seen. Get Followed. Get Recruiting-Ready. Get Opportunity-Ready.

---

## 20-Slide Outline & App Mapping

| # | Slide Title | App Route / Doc | Public-Safe Adjustments | App Support | Not Yet Proven |
|---|-------------|-----------------|-------------------------|-------------|----------------|
| 1 | The AI Growth Staff for the Modern Athlete | `/demo` | — | Public demo headline | Agent coverage at scale |
| 2 | Athletes Are Training Hard But Most Are Still Invisible | `/investor-package#problem` | No visibility guarantees | Investor problem section | Market-wide quantification |
| 3 | Families Do Not Want Another Profile — They Want Momentum | `/investor-package#family-pain`, `docs/BUYER_ONE_PAGER.md` | Momentum, not outcomes | Parent buyer copy | Family retention metrics |
| 4 | Focus on Training — Athlete Houze Runs the Growth Engine | `/demo` | — | Demo subheadline | Fully automated engine |
| 5 | Effort Becomes Proof — Proof Becomes Trust — Trust Becomes Opportunity | `/dashboard/passport` | Trust ≠ guaranteed offers | Passport, proof cards | Conversion at cohort scale |
| 6 | Every Place Work Exists, Athlete Houze Adds an Agent | `/dashboard` | Draft-only external actions | Orchestration, agents | All work surfaces covered |
| 7 | Athletes Should Know Exactly What to Train… | `/dashboard` | — | Missions, plans | Cross-sport validation |
| 8 | Recruiting Should Be Based on Fit, Not Hope | `/dashboard/passport` | Fit docs, not guarantees | School-fit cards | Coach-validated fit models |
| 9 | The Athlete Trains — Athlete Houze Turns the Work Into Content | `/dashboard` | Human review required | Content drafts | Publish-ready at scale |
| 10 | Posting Is Not Enough — Athletes Need Distribution | `/dashboard` | Draft-only outreach | Notification drafts | Live distribution integrations |
| 11 | Social Media Creates Attention — NILRoster Converts It | `/dashboard/passport` | Readiness, not deals | Share links, sponsor path | Evidenced conversion funnel |
| 12 | Sponsors Need More Than Access — They Need Reliability | `/dashboard/pilot-proof` | Proof + fit, not money promises | Sponsor readiness records | Campaign outcome linkage |
| 13 | Alumni Should Be a Growth Channel… | `/dashboard` | — | Alumni impact panel | Tracked alumni attribution |
| 14 | One System, Multiple Stakeholders, Shared Momentum | `/dashboard` | — | Multi-stakeholder UI | Full ecosystem adoption |
| 15 | Athlete Houze Monetizes the Growth Engine | `/dashboard/pilot-proof` | Evidenced revenue only | Founding packages, assessments | Repeatable revenue at scale |
| 16 | Start Narrow — Prove the Growth Sprint — Expand the Ecosystem | `/dashboard/pilot-proof`, `/dashboard/gtm-proof` | — | Pilot + GTM dashboards | Multi-cohort Growth Sprint proof |
| 17 | We Operate Around Minors, Money, Schools, Sponsors, and Claims | `/dashboard/demo`, `docs/SAFETY_AND_TRUST_RULES.md` | — | Readiness checks, sanitization | Formal compliance certs |
| 18 | The Guarantee Is Momentum, Not Magic | `/demo` | — | Trust line on public demo | Momentum as validated predictor |
| 19 | The Moat Is the Athlete Graph | `/dashboard` | — | Graph snapshots, momentum | Network effects at density |
| 20 | Get Better… Get Opportunity Ready | `/demo` | **Replace "Get Recruited" → "Get Recruiting-Ready"** | Public closing line | End-to-end readiness at scale |

---

## Public-Safe Copy Adjustments

| Original / Risky | Public-Safe Replacement |
|------------------|-------------------------|
| Get Recruited | Get Recruiting-Ready |
| Get paid / earn at scale | Opportunity-readiness / organize proof |
| NIL READY · 100% | Opportunity-Ready · Growth Sprint |
| Home Base for the Modern Athlete | AI Growth Staff for the Modern Athlete |
| Guaranteed recruiting / NIL / followers | Momentum, proof, fit, readiness |
| Injury prevention analytics | Load management and wellness tracking |

---

## Deliverable Checklist

- [x] `/demo` — deck positioning lines
- [x] `/investor-package` — deck-order narrative
- [x] `getPublicDemoSummary()` — headline, subheadline, proof, trust, moat
- [x] `getInvestorProofSummary()` — 19 deck sections + evidence fields
- [x] `docs/FOUNDER_DEMO_SCRIPT.md` — route-by-route walkthrough
- [x] `docs/MVP_PHASE_PRD.md` — built / stubbed / to prove
- [x] `docs/BUYER_ONE_PAGER.md` — buyer-safe personas
- [x] `docs/SAFETY_AND_TRUST_RULES.md` — allowed/banned deck rules
- [x] Sprint 10 tests in `src/lib/pitch-deck/pitch-deck.test.ts`

---

## What Screens Support Each Claim

| Claim | Supporting Screen | Limitation |
|-------|-------------------|------------|
| AI Growth Staff | `/dashboard` orchestration | Not all agents production-hardened |
| Training intelligence | `/dashboard` missions + plans | Sport-specific validation pending |
| Proof → trust | `/dashboard/passport` | Share requires publish + review |
| Fit not hope | Passport school-fit cards | Not coach-validated at scale |
| Sponsor reliability | `/dashboard/pilot-proof` | No live campaign outcomes |
| Growth Sprint wedge | Pilot + GTM proof | Demo-seeded walkthrough data is not real traction |
| Athlete Graph moat | `/dashboard` graph summary | Density/network effects unproven |
| Momentum not magic | `/demo` trust line | Policy statement, not metric guarantee |

---

## Demo vs Real Traction on `/investor-package`

- **Demo-seeded records** (`seedDemoPilotProof`, `seedDemoGtmProof`, demo cohort key, `source: "demo-seed"`, known walkthrough contacts) are **demonstration data** for founder walkthroughs.
- They appear under **Demo Walkthrough Data (Not Real Traction)** — not in **What Is Built** / `currentProof`.
- **Real/manual non-demo records** may appear as evidenced proof only when actually recorded and not synthetic.
- Missing or demo-only data stays in **notYetProven** with explicit language.

---

## Related Files

- `src/lib/pitch-deck/` — summary functions and slide metadata
- `src/lib/investor-deck.ts` — 20-slide deck titles (viewer)
- `docs/FOUNDER_DEMO_SCRIPT.md` — live demo script
- `docs/SAFETY_AND_TRUST_RULES.md` — language guardrails

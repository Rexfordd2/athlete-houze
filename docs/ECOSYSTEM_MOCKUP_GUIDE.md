# Ecosystem Mockup Guide — Sprint 11.1

## What This Mockup Is

The `/ecosystem-demo` route is a **static, public-safe product vision walkthrough** for Athlete Houze. It shows the full future-state ecosystem without requiring a database, backend services, or live integrations.

Use it when:

- The external live dashboard demo is unavailable or unstable
- You need to explain the end-state vision to investors, partners, or families
- You want a clickable narrative across athlete types, modules, and stakeholders

## What This Mockup Is Not

This is **not**:

- A live product workflow
- A functional app with auth, payments, or mutations
- Real traction, customer data, or performance metrics
- A promise of recruiting, NIL, sponsor, or follower outcomes
- Medical, compliance, or NCAA certification claims

Every section is labeled: **Future-State Mockup — Not a Live Product Workflow**.

## How to Present It

### Recommended Route Order

1. **`/demo`** — Start at the demo hub; click **Explore the Ecosystem Mockup**
2. **`#hero`** — Set thesis: "The AI Growth Staff for the Modern Athlete"
3. **`#ecosystem-map`** — Walk through all 11 brand modules and status labels
4. **`#athlete-types`** — Pick 2–3 athlete types relevant to your audience
5. **`#use-case-matrix`** — Show breadth of use cases across types
6. **`#journey`** — Explain the core loop: Train → Improve
7. **`#stakeholders`** — Map value to parents, coaches, sponsors, alumni
8. **`#now-vs-future`** — Clarify MVP vs roadmap
9. **`#end-goal`** — Close with "Momentum, not magic."

### Key Talking Points

- **The athlete trains.** Athlete Houze runs the growth engine around them.
- **Effort becomes proof. Proof becomes trust. Trust becomes opportunity.**
- **The guarantee is momentum, not magic.**
- **The moat is the Athlete Graph.**

## Module Definitions

| Module | Role | Status (typical) |
|--------|------|------------------|
| Athlete Houze Command Center | Central OS and AI Growth Staff layer | MVP |
| Monster Mastery | Physical training and performance planning | Mockup |
| Vanta | Movement capture, assessments, video proof | Future-State |
| GameSpeed | Reaction, perception, game-time readiness | Future-State |
| Secrets to Athleticism AI | Athletic IQ and movement education | Mockup |
| Rex Recovery Network | Recovery support and return-to-training organization | Mockup |
| NILRoster | Athlete identity, profile, recruiting-readiness | Mockup |
| NIL Base | School/org/sponsor NIL operations | Future-State |
| Iron Grid | Storytelling and athlete media | Future-State |
| Alumni Impact Network | Community backers and funding pathways | Mockup |
| Houze Wallet | Rewards, credits, participation tracking | Future-State |

## Use Case Matrix Explanation

The matrix shows **21 use cases** across **9 athlete types**. A checkmark means the capability is relevant for that type. Short notes clarify context (e.g., "Modified" for comeback athletes).

This is a planning tool — not a feature checklist or delivery commitment.

## MVP vs Future-State

**Now / MVP** includes Athlete Graph, Momentum Score, Autopilot Actions, Athlete Passport, demo dashboards, investor package, pilot/GTM proof, and this static mockup.

**Near-Term** includes better UX, role-specific dashboards, onboarding, assessment events, richer profiles, and parent/coach views.

**Future-State** includes live Vanta/GameSpeed integrations, NILRoster public profiles, NIL Base enterprise ops, Houze Wallet, Alumni Impact marketplace, Iron Grid network, and sponsor campaign engine.

Always distinguish what exists today from what is vision.

## Banned Claims

Do not say or imply during presentations:

- Guaranteed scholarship, NIL deal, sponsor money, followers, or offers
- Guaranteed recruiting results
- NCAA approved or compliance guaranteed
- Injury proof or prevents injury
- Production-ready payments, auth, email, SMS, CRM, or recruiting integrations

See [SAFETY_CLAIMS.md](./SAFETY_CLAIMS.md) for the full list.

## Allowed Language

Prefer: momentum, readiness, visibility, proof, fit, opportunity-readiness, recruiting-ready, sponsor-ready, growth sprint.

## Follow-Up Questions to Ask Viewers

After the walkthrough, ask:

1. Which athlete type best matches your program or family?
2. Which module would create the most immediate value for you?
3. What proof would you need to see before piloting with real athletes?
4. Who are the key stakeholders on your side (parent, coach, sponsor, alumni)?
5. What does "recruiting-ready" or "sponsor-ready" mean in your context — without outcome guarantees?

## Related Routes

- `/demo` — Demo hub with ecosystem mockup CTA
- `/investor-package` — Investor proof package (may require DB for live data)
- `/` — Campus home with 3D ecosystem map

## Technical Notes

- Renders without `DATABASE_URL`
- No server actions or mutations
- `noindex` — not intended for public SEO

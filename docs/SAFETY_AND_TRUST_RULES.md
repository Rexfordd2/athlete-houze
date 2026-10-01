# Safety and Trust Rules — Athlete Houze

Canonical safety, claims, privacy, and demo rules for all public surfaces, documentation, and sales conversations.

**Trust promise:** Momentum, not magic.

---

## Public-safe claims

Use these terms when describing Athlete Houze value:

- **momentum**
- **readiness**
- **visibility**
- **proof**
- **fit**
- **opportunity-readiness**
- **recruiting-ready** (readiness language — not outcome promises)
- **sponsor-ready**
- **recovery support**
- **return-to-training organization**
- **growth sprint**

### Safe phrasing examples

- "Helps organize proof and next steps"
- "Supports development documentation and review workflows"
- "Drafts only — human review required"
- "Designed to make athletes easier to evaluate"
- "Pilot metrics show structured assessment activity" (when data exists)
- "Momentum, not magic"
- "Opportunity-readiness reflects organized proof — not guaranteed outcomes"

### Public-safe closing line

> Get Better. Get Seen. Get Followed. Get Recruiting-Ready. Get Opportunity-Ready.

**Do not** use "Get Recruited" on public pages, share links, or buyer-facing docs.

**Internal deck slide 20** may use "Get Recruited" — public copy must use "Get Recruiting-Ready."

---

## Banned claims

Do not say or imply:

| Category | Banned |
|----------|--------|
| **Outcomes** | Guaranteed scholarship, recruiting result, NIL deal, sponsor money, followers, or offer |
| **Compliance** | NCAA approved, compliance guaranteed, legal compliance certifications not held |
| **Medical** | Injury proof, prevents injury, medical advice, clinical guarantees |
| **Professional advice** | Legal advice, financial advice, tax advice |
| **Performance** | "Will get recruited," "will earn," 100% success rates |
| **Production integrations** | Production-ready payments, auth, email, SMS, CRM, or recruiting integrations (when not live) |

---

## Minor data handling

- Do not scrape or store private minor contact information (phone, email, social handles) without documented guardian opt-in
- Do not scrape parent phone numbers from any source
- Do not scrape social DMs or private messages
- Passport share links show only **published, approved** content — no raw athlete graph JSON or internal review notes
- Demo feedback notes: redact PII; reject notes that are mostly sensitive content (`sanitize-demo-feedback.ts`)
- Focus group recordings require guardian consent for minors

---

## Contact and outreach rules

### Recruiter Map / Contact Intelligence

- **Public institutional contacts only** — official staff directories, published camp pages
- Every contact must have a `sourceUrl` on a public institutional page
- Honor `doNotContact` flags
- **No automatic outreach** in MVP — lookup/reference only

**Football Opportunity Graph** is a source-linked pathway database for football opportunities across college, high school, youth/flag, adult/recreational, semi-pro, pro/developmental, and international football.

| Rule | Detail |
|------|--------|
| Coverage | Pass 1 starter data — not globally complete |
| Verification | Verify every source URL before outreach |
| Contacts | Public-source only |
| Outreach | Individual outreach only — no bulk messaging |
| Sending | No email is sent from Athlete Houze MVP |
| Staleness | Contact data can become stale — re-verify periodically |
| Removal | Honor removal and do-not-contact requests |

### Demand Validation CRM (founder/internal only)

> Demand CRM has been removed from the customer-facing MVP. Rules below apply to `/founder/demand-crm` and founder-led discovery workflows only.

- Store contacts only with **explicit or documented opt-in**
- Never import scraped lists
- Outreach content is **draft-only** — human review before any external send
- No coach spam, mass email, or SMS automation in MVP

### General

- No automatic email, SMS, or DM sending in demo or MVP modes
- Notification drafts in Command Center require human approval

---

## No legal / medical / financial guarantees

- Athlete Houze does not provide legal, NCAA compliance, medical, or financial advice
- Momentum scores reflect documented activity signals — not clinical or predictive guarantees
- Recovery features use "recovery support" and "return-to-training organization" — not injury prevention or rehab claims
- Sponsor and recruiting features show structure and readiness documentation, not outcomes
- NIL features do not guarantee deals, payments, or contract terms

---

## Demo privacy rules

### Environment modes

| Mode | Mutations | Reset |
|------|-----------|-------|
| `demo_readonly` / `preview_readonly` | Disabled | Disabled |
| `demo_writable` + `ENABLE_DEMO_MUTATIONS=true` | Enabled | Optional with `ENABLE_DEMO_RESET` |
| Production default | Disabled | Disabled |

Guards: `src/lib/dev/mvp-guards.ts`

### Public share safety

- Only published passport content on `/passport/share/[token]`
- Audience-specific views: parent, coach, recruiter, sponsor, operator, demo
- No private metadata, internal notes, or secrets on public views
- `/dev/health` returns 404 in production unless `ENABLE_DEV_HEALTH=true`

### Demo data labeling

- Data from `seedDemoPilotProof` / `seedDemoGtmProof` must be labeled **Demo Walkthrough Data (Not Real Traction)**
- Investor package separates demo-seeded records from evidenced traction
- Never fabricate revenue, pipeline, or interview counts

### SEO / indexing

- Demo and dashboard routes use `noindex` where configured (`robots.ts`)
- Ecosystem mockup is not intended for public SEO

---

## NIL / recruiting / sponsor disclaimers

- Athlete Houze does not guarantee NIL deals, recruiting offers, or sponsor contracts
- Recruiting-ready and sponsor-ready describe **documentation state** — not outcomes
- Fit maps and school-fit cards are planning aids — not offer predictions
- All outreach in demo mode is draft-only

---

## Enforcement in code

| Area | Location |
|------|----------|
| Demo mutation guards | `src/lib/dev/mvp-guards.ts` |
| Demo feedback sanitization | `src/lib/demo/sanitize-demo-feedback.ts` |
| Public proof safety checks | `src/lib/proof-package/run-public-proof-safety-check.ts` |
| Share link audience controls | `src/app/api/passport/share-link/route.ts` |
| Demo route expectations | `src/lib/demo/demo-route-map.ts` |

Run `npm run test` — includes `mvp-guards.test.ts`, `proof-package.test.ts`, and related safety tests.

---

## Pitch deck and public surface alignment

| Surface | Route / doc |
|---------|-------------|
| Public demo | `/demo` |
| Investor narrative | `/investors` (`/investor-package` is a permanent redirect kept for old links) |
| Founder walkthrough | `docs/FOUNDER_DEMO_SCRIPT.md` |
| Slide mapping | `docs/UPDATED_PITCH_DECK_ALIGNMENT.md` |

---

## Related documentation

- [MVP_PHASE_PRD.md](./MVP_PHASE_PRD.md)
- [RECRUITER_MAP_PRD.md](./RECRUITER_MAP_PRD.md)
- [DEMAND_VALIDATION_CRM_PRD.md](./DEMAND_VALIDATION_CRM_PRD.md)
- [FOCUS_GROUP_RESEARCH_PLAN.md](./FOCUS_GROUP_RESEARCH_PLAN.md)

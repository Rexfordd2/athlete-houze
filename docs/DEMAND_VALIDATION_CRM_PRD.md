# Demand Validation CRM PRD

> **Founder/internal only (RC-4A):** Demand CRM has been removed from the customer-facing MVP. This surface lives at `/founder/demand-crm` and is not linked from athlete-facing navigation.

## Overview

The **Demand Validation CRM** is a lightweight contact-sheet system for recording **opt-in interest** during pilots, demos, and customer discovery — not a production CRM with email automation, scraping, or payment integrations.

**Current mock surface:** `/dashboard/gtm-proof`

**Purpose:** Prove market demand with evidenced metrics (waitlist signups, partner interest, LOIs, pilot requests) without fabricating traction.

---

## Problem

Founders need to track who expressed interest, what they care about, and what proof would unlock a pilot — without building Salesforce, sending automated emails, or storing sensitive data inappropriately.

---

## What this is

- Structured contact sheets for demand validation
- Pipeline stages for partner and pilot conversations
- Proof metrics dashboard (interviews, LOIs, pilot requests, conversions)
- Draft outreach notes (human review required — never auto-sent in MVP)

## What this is not

- Production CRM (HubSpot, Salesforce replacement)
- Email/SMS automation or drip campaigns
- Scraped contact lists
- A system to store minors' private contact data without guardian consent
- Legal, medical, or financial record storage

---

## Stakeholder categories

Each contact is tagged with one or more categories:

| Category | Examples |
|----------|----------|
| **Athletes** | Founding athletes, pilot participants |
| **Parents** | Guardians of pilot athletes |
| **School coaches** | HS/college coaching staff (institutional context) |
| **Club coaches / managers** | Travel/club program leaders |
| **Athletic trainers** | AT staff at schools or clubs |
| **Physical therapists** | PT clinics, sports medicine partners |
| **Massage / recovery / wellness therapists** | Recovery network partners |
| **Nutritionists** | Sports nutrition consultants |
| **Businesses** | Local businesses exploring athlete partnerships |
| **Sponsors** | Brands evaluating sponsor-readiness pilots |
| **Endorsers** | Public figures, alumni endorsers |
| **Donors** | Alumni or community donors |
| **Sports organizations** | Leagues, federations, event operators |
| **Schools** | Athletic departments, AD offices |
| **NIL operators** | Collectives, NIL management firms |

---

## Contact sheet object

```typescript
interface DemandValidationContact {
  id: string;
  displayName: string;
  categories: StakeholderCategory[];
  organization?: string;
  role?: string;
  email?: string;              // opt-in only
  phone?: string;              // opt-in only — never scraped
  source: "waitlist" | "demo" | "event" | "referral" | "interview" | "inbound" | "outbound_manual";
  optInStatus: "explicit" | "implied_event" | "pending";
  optInDate?: string;
  interestTags: string[];      // e.g. "pilot", "sponsor", "assessment_event"
  notes?: string;              // operator notes — redact PII for demos
  pipelineStage?: "awareness" | "discovery" | "pilot_discussion" | "loi" | "committed" | "churned";
  createdAt: string;
  updatedAt: string;
  isDemoSeed: boolean;         // label demo data clearly
}
```

---

## Opt-in rules

### Required for storage

- **Explicit opt-in:** Form submission, signed LOI, recorded verbal consent, event registration with privacy notice
- **Implied event opt-in:** Business card exchange at demo with stated purpose; event scan with published privacy policy
- **Operator entry:** Manual entry only when consent is documented in interview notes

### Prohibited

- Scraped emails or phone numbers from websites, social media, or directories
- Parent contact info obtained without guardian consent
- Minor direct contact without guardian involvement
- Purchased lead lists
- Contacts marked do-not-contact in Recruiter Map

---

## What not to store

| Data type | Reason |
|-----------|--------|
| Parent phone numbers (scraped) | Privacy / minor safety |
| Minor social media handles (scraped) | Privacy |
| Medical records or injury details | Not a health record system |
| Financial account numbers | Not a payment system |
| Legal advice or compliance opinions | Not a legal engine |
| Passwords or third-party credentials | Security |
| Full conversation transcripts with unredacted PII in public demos | Demo safety |

Redact or reject demo feedback notes that are mostly sensitive content (see `src/lib/demo/sanitize-demo-feedback.ts`).

---

## Proof metrics

Track evidenced demand — never fabricate:

| Metric | Definition | Source |
|--------|------------|--------|
| **Waitlist signups** | Email/form signups with explicit opt-in | Waitlist form, `/demo` |
| **Partner interest** | Tagged contacts in discovery stage | GTM proof contacts |
| **LOIs** | Signed or written letters of intent | Manual upload/record |
| **Pilot requests** | Formal pilot applications | GTM proof pipeline |
| **Interview counts** | Completed discovery interviews | GTM proof discovery log |
| **Paid profile conversions** | Founding package purchases (when real) | Pilot proof / billing (future) |
| **Event scans** | QR/event check-ins with opt-in | Assessment events (future) |

**Demo-seeded records** (`isDemoSeed: true`, `source: "demo-seed"`) must be labeled **Demo Walkthrough Data (Not Real Traction)** on investor-facing surfaces.

---

## Pipeline stages

```
Awareness → Discovery → Pilot Discussion → LOI → Committed → (Churned)
```

- **Awareness:** Knows Athlete Houze exists
- **Discovery:** Completed or scheduled interview
- **Pilot Discussion:** Evaluating pilot terms
- **LOI:** Non-binding letter of intent received
- **Committed:** Pilot agreement or paid founding package
- **Churned:** Declined or gone cold (with reason note)

Revenue and pipeline figures are **evidenced only when manually recorded** — never auto-generated.

---

## MVP features (current + planned)

| Feature | Status | Surface |
|---------|--------|---------|
| Contact list with categories | Exists (mock) | `/dashboard/gtm-proof` |
| Discovery interview log | Exists (mock) | GTM proof |
| Partner pipeline stages | Exists (mock) | GTM proof |
| Commitment tracking | Exists (mock) | GTM proof |
| Outreach drafts | Exists — draft-only | GTM proof |
| Proof metrics computation | Exists | `compute-gtm-proof-metrics` |
| Waitlist integration | Planned | `/demo` form |
| LOI document upload | Planned | Near-term |
| Email automation | **Out of scope** | — |

---

## Relationship to GTM Proof dashboard

`/dashboard/gtm-proof` is the current implementation surface:

- Customer discovery interviews
- Contact sheets with stakeholder categories
- Partner pipeline and commitments
- Outreach drafts (never auto-sent)
- Investor proof summary linkage via `/investor-package`

Refinements in BUILD_ORDER step 8 align UI copy and data model with this PRD.

---

## Safety and trust

- No guaranteed pilot slots, deals, or outcomes in outreach copy
- All metrics labeled when demo-seeded
- No automatic outreach in MVP

See [SAFETY_AND_TRUST_RULES.md](./SAFETY_AND_TRUST_RULES.md).

---

## Acceptance criteria

- [ ] Contact model includes opt-in status, categories, and demo-seed flag
- [ ] GTM proof dashboard labels demo data vs. evidenced traction
- [ ] No auto-send outreach in MVP
- [ ] Investor package separates demo walkthrough data from real records
- [ ] Proof metrics match definitions in this PRD
- [ ] Focus group insights can be coded into contact notes (see FOCUS_GROUP_RESEARCH_PLAN)

---

## Related documentation

- [MVP_PHASE_PRD.md](./MVP_PHASE_PRD.md)
- [FOCUS_GROUP_RESEARCH_PLAN.md](./FOCUS_GROUP_RESEARCH_PLAN.md)
- [RECRUITER_MAP_PRD.md](./RECRUITER_MAP_PRD.md)
- [BUILD_ORDER.md](./BUILD_ORDER.md) — step 8

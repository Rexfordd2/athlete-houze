# Recruiter Map / Contact Intelligence PRD

## Overview

**Recruiter Map** (also called **Contact Intelligence**) is a reference layer that helps athletes, families, and operators find **public institutional recruiting contacts** — not a contact scraper and not an outreach automation tool.

**Starting sport:** Football

**Expansion path:** Every recruitable sport via a multi-sport configuration framework (see BUILD_ORDER step 10).

**MVP posture:** Lookup and reference only. **No automatic outreach.**

**Customer-facing MVP surfaces on `/dashboard/recruiter-map`:**

| Surface | Role |
|---------|------|
| **Recruiter Map** | Football-first recruiting pipeline and fit tiers |
| **Football Opportunity Graph** | Places to keep playing — camps, clubs, JUCO, transfer, walk-on routes |
| **Recruiter Contact Engine** | Public-source contacts and opportunity routing — verify before use |
| **Coach Outreach Drafts** | Draft-only individual outreach — human-reviewed, no email sent |

**Football Opportunity Graph** is a source-linked pathway database for football opportunities across college, high school, youth/flag, adult/recreational, semi-pro, pro/developmental, and international football.

**Safety (customer-facing):**

- Not globally complete — coverage pass starter data
- Verify every source URL before use
- Public-source contacts only
- Individual outreach only — no bulk messaging
- No email is sent from Athlete Houze
- Honor removal/do-not-contact requests
- Contact data can become stale

---

## Problem

Recruiting research is fragmented. Families and athletes waste time hunting staff directories, camp pages, and program contact pages across dozens of schools. They need organized, verifiable **public** contact references — not spam tools or private data harvesting.

---

## What this is

- A structured directory of **public institutional contacts** (coaching staff, recruiting coordinators, program offices)
- Sport-specific recruiting context (division, position needs, camp URLs)
- Source attribution with last-verified dates and confidence scores
- A planning aid for school-fit and outreach **draft** preparation (human review required)

## What this is not

- A contact scraper for private individuals
- A tool to collect parent phone numbers, minor contact info, or social DMs
- An automatic email, SMS, or DM sender
- A guarantee of recruiting outcomes or coach responses
- NCAA compliance or legal advice

---

## Data principles

### Public institutional contacts only

Acceptable sources:

- Official university athletic department staff directories
- Official high school athletic department pages (staff listed publicly by the institution)
- Published camp/clinic registration pages with institutional contact info
- Governing-body published directories (where publicly listed)

**Never collect:**

- Private parent or guardian phone numbers or emails
- Minor athlete contact information scraped from social media
- Social media DMs or private messages
- Paywalled or login-required contact databases without license
- Contacts behind consent walls without documented opt-in

### Consent and do-not-contact

Every contact record tracks:

| Field | Purpose |
|-------|---------|
| `consentStatus` | `public_directory` \| `institutional_listing` \| `unknown` |
| `doNotContact` | Boolean — honor requests to exclude from any future outreach features |
| `doNotContactReason` | Optional operator note |
| `lastVerifiedAt` | ISO date when source was last checked |
| `sourceUrl` | Canonical public URL where contact was found |
| `confidenceScore` | 0–100 based on source quality and recency |

---

## Contact object (core schema)

```typescript
interface RecruiterContact {
  id: string;
  sportCode: string;           // e.g. "football", "basketball-mens"
  institutionName: string;
  institutionType: "ncaa_d1" | "ncaa_d2" | "ncaa_d3" | "naia" | "juco" | "high_school" | "club" | "other";
  division?: string;
  conference?: string;
  role: string;                // e.g. "Recruiting Coordinator", "Head Coach"
  contactName: string;
  contactTitle?: string;
  email?: string;              // only if on public directory
  phone?: string;              // only if on public directory
  sourceUrl: string;
  lastVerifiedAt: string;
  consentStatus: "public_directory" | "institutional_listing" | "unknown";
  doNotContact: boolean;
  confidenceScore: number;     // 0–100
  notes?: string;              // operator notes, not shown publicly
}
```

---

## Sport configuration object

```typescript
interface SportConfig {
  sportCode: string;
  displayName: string;
  governingBodies: string[];   // e.g. ["NCAA", "NAIA"]
  seasonWindow?: { start: string; end: string };
  recruitingCalendarNotes?: string;
  positionTaxonomy: string[];  // sport-specific positions
  enabled: boolean;
  expansionPriority: number;
}
```

**Football** is `enabled: true` at launch. Other sports ship with config stubs and `enabled: false` until validated.

---

## Football-specific fields

Extend contact or institution records for football:

| Field | Description |
|-------|-------------|
| `footballDivision` | FBS, FCS, D2, D3, NAIA, JUCO, HS |
| `conference` | e.g. SEC, Big Ten, local league |
| `positionNeeds` | Array of position codes with optional priority |
| `campUrls` | Official camp/clinic registration URLs |
| `staffDirectoryUrl` | Link to official staff page |
| `recruitingQuestionnaireUrl` | Official online questionnaire if published |
| `preferredWalkOnPolicy` | Text note from public materials — not advice |
| `geographicRegion` | State/region for map filtering |

---

## Multi-sport expansion fields

| Field | Description |
|-------|-------------|
| `sportCode` | Standardized code (e.g. `soccer-womens`, `volleyball-mens`) |
| `governingBody` | NCAA, NAIA, NFHS, USSF, etc. |
| `seasonWindow` | Primary recruiting/contact relevance window |
| `positionTaxonomy` | Sport-specific position list |
| `eligibilityNotes` | Public-facing context only — not compliance advice |
| `transferPortalRelevant` | Boolean for sports where portal timing matters |

### Expansion order (recommended)

1. Football (MVP)
2. Basketball (men's / women's)
3. Soccer, volleyball, baseball/softball
4. Track, swimming, lacrosse, wrestling
5. Remaining recruitable sports per demand validation signals

---

## MVP features

| Feature | In MVP | Notes |
|---------|--------|-------|
| Browse football contacts by institution | Yes | Mock/seed data |
| Filter by division, region, position needs | Yes | UI mock |
| View source URL and last verified | Yes | Trust signal |
| Mark do-not-contact | Yes | Operator only |
| Link to school-fit / passport context | Yes | Read-only |
| Automatic email/SMS/DM | **No** | Draft outreach stays in GTM proof only |
| Live scraping | **No** | Manual seed + public URL references |
| Minor/private contact collection | **No** | Hard block |

**Planned route:** `/dashboard/recruiter-map` (BUILD_ORDER step 9)

---

## User stories

1. **As an athlete**, I can browse public football recruiting contacts for target schools so I know where official program information lives.
2. **As a parent**, I can see source URLs and last-verified dates so I trust the reference is current.
3. **As an operator**, I can add/edit contacts from public directories only, with confidence scores and do-not-contact flags.
4. **As a coach (future)**, I can see which contacts are institutional listings vs. unverified.

---

## Safety and trust

- No outcome guarantees ("contacting this coach will get you recruited")
- No NCAA compliance claims
- All displayed contacts must have a `sourceUrl` on a public institutional page
- Outreach drafts (if linked from passport/GTM) remain **draft-only** with human review

See [SAFETY_AND_TRUST_RULES.md](./SAFETY_AND_TRUST_RULES.md).

---

## Acceptance criteria

- [ ] PRD approved and linked from MVP_PHASE_PRD
- [ ] Mock route renders football contact list from seed data
- [ ] No automatic outreach buttons in MVP
- [ ] Every contact shows source URL and last verified date
- [ ] Sport config stub exists for multi-sport expansion
- [ ] Tests cover do-not-contact and confidence score display
- [ ] Public safety check passes — no banned claims in UI copy

---

## Related documentation

- [MVP_PHASE_PRD.md](./MVP_PHASE_PRD.md)
- [ECOSYSTEM_MAP.md](./ECOSYSTEM_MAP.md)
- [DEMAND_VALIDATION_CRM_PRD.md](./DEMAND_VALIDATION_CRM_PRD.md)
- [BUILD_ORDER.md](./BUILD_ORDER.md) — steps 9–10

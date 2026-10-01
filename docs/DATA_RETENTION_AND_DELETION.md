# Data Retention and Deletion

**Created:** 2026-07-14  
**Scope:** Documentation-only inventory of where athlete-adjacent data lives today, what deletion/export exists, and the proposed future workflow.  
**Companion:** [`TRUST_AND_SAFETY_REVIEW.md`](./TRUST_AND_SAFETY_REVIEW.md), [`LEGAL_REVIEW_QUEUE.md`](./LEGAL_REVIEW_QUEUE.md)

**Disclaimer:** Retention periods and legal deletion duties are for counsel to set (`LEGAL_REVIEW_QUEUE.md` items 5–6). This file does **not** assert compliance. Engineering must not invent retention SLAs in product copy without counsel text.

---

## Current state (summary)

| Capability | Status | Classification |
|------------|--------|----------------|
| User-facing deletion request | **Missing** | **fix before beta** · **legal review** |
| User-facing export / portable copy | **Missing** | **fix before beta** · **legal review** |
| Operator SOP for deletion/export | **Missing** (this doc starts the inventory) | **fix before beta** |
| Soft revoke (support-team invites/links) | **Exists** (engine) | **pass** · **later hardening** |
| Passport share revoke writer/UI | **Schema only** | **fix before beta** |
| Published retention schedule | **Missing** | **legal review** |
| Contact lake historical row deletion | **Policy: prefer mark unusable, do not delete** | **legal review** (vs parent deletion asks) |

---

## Proposed future workflow (not implemented)

```text
1. Request received (athlete / guardian / counsel)
2. Verify identity and authority (auth product + operator check)
3. Scope data classes (tables below)
4. Execute: export bundle and/or delete/anonymize per counsel SLA
5. Soft-revoke shares/invites; rotate tokens
6. Write audit event (who, what, when, exceptions)
7. Confirm to requester using counsel-approved language
```

Until this exists, treat real youth PII storage as out of scope for public beta.

---

## Data-class inventory

### 1. Users and guardians

| Field | Content |
|-------|---------|
| **Location** | Postgres `users`, `guardians` (`src/db/schema/core.ts`) |
| **Purpose** | Account roles; guardian↔athlete link (schema + seed/demo) |
| **Typical identifiers** | UUID user/athlete IDs; email; full name; relationship |
| **Retention today** | Indefinite while DB row exists; no TTL |
| **Deletion today** | None productized |
| **Export today** | None |
| **Classification** | **fix before beta** (if real accounts) · **legal review** |
| **Proposed future** | Cascade or anonymize guardian/user on verified deletion; export JSON of profile fields |

### 2. Athletes / profiles

| Field | Content |
|-------|---------|
| **Location** | `athletes`, profile-related tables (`src/db/schema/core.ts`, `profile.ts`, progressive graph schema) |
| **Purpose** | Athlete identity, grad year, opportunity profile, progressive enrichment |
| **Typical identifiers** | `DEMO_ATHLETE_ID` in many routes; grad year; school/level; goals JSON |
| **Retention today** | Indefinite |
| **Deletion / export today** | None |
| **Classification** | **fix before beta** · **legal review** |
| **Proposed future** | Athlete-centric deletion root; export graph + profile snapshot |

### 3. Recruiting-board sessions and artifacts

| Field | Content |
|-------|---------|
| **Location** | `recruiting_board_*` tables (`src/db/schema/recruiting-board.ts`); client resume via session ID APIs |
| **Purpose** | Intake → engine build → Best 25 / drafts / weekly tasks / verification |
| **Typical identifiers** | `sessionId` (UUID); athlete-linked fields; school targets (public org data in gated packages) |
| **Retention today** | Indefinite in DB when persistence enabled; browser resume keys are local |
| **Deletion / export today** | None productized; client packages already strip private contacts via `safety-gates.ts` |
| **Classification** | **fix before beta** for owner binding · **legal review** for retention |
| **Proposed future** | Delete session tree by `sessionId` / athleteId; export sanitized board JSON |

### 4. Football lead-magnet resume and analytics

| Field | Content |
|-------|---------|
| **Location** | Browser `sessionStorage` / resume bridges into recruiting-board session; analytics buffer key `athlete-houze-football-analytics` (`src/lib/football-lead-magnet/analytics.ts`) |
| **Purpose** | Anonymous game plan → optional save; privacy-conscious events |
| **Typical identifiers** | Event names, readiness, stageId, youthPath flags — scrubbed of email/phone/URL |
| **Retention today** | Browser session / buffer max 50 events; cleared with storage |
| **Deletion / export today** | User clears browser storage; no server DSAR path for buffer alone |
| **Classification** | **pass** for scrub design · **legal review** for disclosure |
| **Proposed future** | Disclose in Privacy Policy; if servering analytics later, add TTL + scrub |

### 5. Progressive profile client state

| Field | Content |
|-------|---------|
| **Location** | Client/local storage for progressive extras (including `guardianPathAcknowledged`) |
| **Purpose** | Enrichment wizard state |
| **Typical identifiers** | Module progress; acknowledgments; optional free-text fields (intake bans DOB/phone patterns) |
| **Retention today** | Browser-scoped |
| **Deletion / export today** | Clear site data |
| **Classification** | **pass** (local) · **fix before beta** when mirrored to durable server rows with real youth |
| **Proposed future** | Server durable state joins athlete deletion root |

### 6. Athlete Graph rows and graph audit

| Field | Content |
|-------|---------|
| **Location** | Athlete graph tables + `athlete_graph_audit_events` (`src/db/schema/athlete-graph.ts`, `src/lib/athlete-graph/audit.ts`) |
| **Purpose** | Durable evidence, visibility scopes, snapshots; audit of sensitive mutations |
| **Typical identifiers** | athleteId; entity IDs; visibility enums; redacted before/after JSON |
| **Retention today** | Indefinite; audit payloads redact phone/email/DOB/shareToken keys |
| **Deletion / export today** | None productized |
| **Classification** | **fix before beta** · **later hardening** (audit retention vs delete) · **legal review** |
| **Proposed future** | Export allowlisted projections; delete or tombstone rows; counsel decides whether audit rows are retained after deletion |

### 7. Passport, proof cards, share links

| Field | Content |
|-------|---------|
| **Location** | `athlete_passports`, proof cards, `passport_share_links` (`src/db/schema/passport.ts`) |
| **Purpose** | Published passport; capability share tokens (`active` / `revoked` / `expired`) |
| **Typical identifiers** | Share token; athlete name/school/bio (share-safe); access counts |
| **Retention today** | Indefinite; expired/revoked statuses honored on read; **no revoke writer/UI** |
| **Deletion / export today** | Soft revoke conceptually incomplete; no export pack |
| **Classification** | **fix before beta** (revoke + deletion) · **pass** (allowlist on read) |
| **Proposed future** | Revoke all links on deletion request; export share-safe passport JSON; hard-delete or archive per SLA |

### 8. Support-team invitations and links

| Field | Content |
|-------|---------|
| **Location** | Runtime: `.data/support-team` JSON (`src/lib/support-team/store.ts`); DB migration `0016_support_team_collaboration.sql` ready but not primary |
| **Purpose** | Parent/coach/trainer/operator collaboration; invite/revoke/role-change; audit events |
| **Typical identifiers** | Invite tokens (prefix stored in audits); roles; check-in content filtered by visibility |
| **Retention today** | File store indefinite; invite design prefers omit plaintext invitee email |
| **Deletion / export today** | `revokeLink` / invite revoke exist; no full athlete wipe |
| **Classification** | **pass** (revoke semantics) · **later hardening** (DB durability) · **fix before beta** (auth binding) |
| **Proposed future** | On athlete deletion, revoke all links/invites and purge file/DB state; export check-in summaries if counsel includes them |

### 9. Demo feedback notes

| Field | Content |
|-------|---------|
| **Location** | `demo_feedback_notes` (`src/db/schema/demo.ts`); sanitized via `src/lib/demo/sanitize-demo-feedback.ts` |
| **Purpose** | Founder demo feedback capture |
| **Typical identifiers** | sessionId; audience; sentiment; note text (PII redacted on ingest) |
| **Retention today** | Indefinite |
| **Deletion / export today** | None productized |
| **Classification** | **later hardening** for demo-only · **fix before beta** if notes mention real minors |
| **Proposed future** | TTL for demo notes; deletion by session; avoid storing youth PII in notes |

### 10. GTM / pilot proof metrics

| Field | Content |
|-------|---------|
| **Location** | GTM/pilot schema tables; dashboards under `/dashboard/gtm-proof`, `/dashboard/pilot-proof` |
| **Purpose** | Operator evidence / pilot metrics |
| **Typical identifiers** | Pipeline/discovery metrics; demo seed values often non-public in investor registry |
| **Retention today** | Indefinite |
| **Deletion / export today** | None user-facing |
| **Classification** | **later hardening** · protect routes (**fix before beta** for access) |
| **Proposed future** | Separate operator retention; never mix into family DSAR without review |

### 11. Contact lake (football-contact-engine)

| Field | Content |
|-------|---------|
| **Location** | `tools/football-contact-engine/outputs/` (+ backups under `outputs/backups/`) |
| **Purpose** | Public institutional contact intelligence for operators; ranking/outreach drafts |
| **Typical identifiers** | Public emails/phones on org pages; source URLs; verification status; `doNotContact` |
| **Retention today** | Historical rows kept; stale → mark unusable (`STALE_CONTACT_HANDLING.md`); backups zip archives |
| **Deletion / export today** | Honor removal/DNC operationally; policy says do not delete historical rows casually |
| **Classification** | **pass** for public-source policy · **legal review** when parent deletion conflicts with lake retention · **fix before beta** if lake were ever web-served |
| **Proposed future** | Keep lake off public static hosting; document operator DNC procedure; counsel on rights vs archival contact intel |

### 12. Logs, QA artifacts, seed scripts

| Field | Content |
|-------|---------|
| **Location** | Worker/platform logs (not app-wired extensively); local `.qa-*.log` / JSON artifacts; `src/db/seed` |
| **Purpose** | Ops/QA; demo seed |
| **Typical identifiers** | May include athlete UUIDs, paths; deployment redactors exist for some pipelines |
| **Retention today** | Local QA files often untracked; seed creates demo data |
| **Deletion / export today** | Manual |
| **Classification** | **later hardening** |
| **Proposed future** | Exclude PII from logs; rotate QA artifacts; never seed real minors |

### 13. Orchestration / agents / autopilot / review events

| Field | Content |
|-------|---------|
| **Location** | Related Drizzle schemas under `src/db/schema/` |
| **Purpose** | Demo agent runs, autopilot actions, review queue |
| **Typical identifiers** | athleteId (`DEMO_ATHLETE_ID`), action IDs, draft text |
| **Retention today** | Indefinite |
| **Deletion / export today** | None |
| **Classification** | **later hardening** · bind to athlete deletion root when real users exist |
| **Proposed future** | Cascade delete by athleteId; export optional |

---

## Deletion scope map (future)

When a verified athlete/guardian deletion is approved, the intended **engineering** root (subject to counsel exceptions) is:

1. Revoke passport share links and support-team invites/links  
2. Delete or anonymize recruiting sessions for that athlete  
3. Delete graph entities + decide audit retention with counsel  
4. Delete passport/proof rows  
5. Delete/anonymize user + guardian rows  
6. Scrub demo feedback referencing the athlete  
7. Operator: apply DNC / removal on contact lake if athlete PII was ever present (should not be for minors)  
8. Write completion audit  

Export should prefer **share-safe / family-facing** projections first, not raw operator lakes.

---

## Operator interim SOP (until product ships)

Use when a parent or athlete asks to remove data **before** Phase 12 tooling exists:

1. Confirm request in writing; do not collect extra minor PII in email threads.  
2. Identify stores touched (DB demo athlete vs real vs browser-only vs contact lake).  
3. If only browser/local: instruct clear site data; no server work.  
4. If DB: founder/operator manually revokes tokens, deletes rows using DB access — **document the action** offline.  
5. If contact lake: mark DNC / unusable; do not invent private minor contacts.  
6. Escalate unresolved retention conflicts to counsel (`LEGAL_REVIEW_QUEUE.md`).  
7. Do not promise legal timelines in product UI.

**Classification of interim SOP:** **fix before beta** to formalize and train; **legal review** for response language/SLA.

---

## Update — 2026-07-14

Product now exposes `/privacy/request` (operator-reviewed delete/export queue via `.data/privacy` + migration `0017_privacy_consent_and_dsar`). **No automatic hard-delete.** Formal SLAs remain counsel-owned. See `TRUST_AND_SAFETY_REVIEW.md` post-hardening table.

---

## Classifications roll-up

| Gap | Classification |
|-----|----------------|
| No deletion request product | fix before beta · legal review |
| No export request product | fix before beta · legal review |
| No published retention schedule | legal review |
| Passport share revoke incomplete | fix before beta |
| Support-team soft revoke | pass · later hardening |
| Contact lake historical keep policy | legal review (vs DSAR) |
| Football analytics scrub | pass |
| Graph audit redaction | pass · later hardening |

---

## Out of scope for this doc

- Implementing deletion APIs or migrations  
- Changing contact-engine ranking or lake schema contracts  
- Legal determination of whether a given retention choice is required  

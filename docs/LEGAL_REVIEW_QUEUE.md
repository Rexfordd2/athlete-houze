# Legal Review Queue

**Created:** 2026-07-14  
**Source audit:** [`TRUST_AND_SAFETY_REVIEW.md`](./TRUST_AND_SAFETY_REVIEW.md)  
**Priority context:** Phase 12 (Youth privacy + production hardening) is not started (`docs/FOOTBALL_BETA_EXECUTION_STATUS.md`).

## Disclaimer

This queue is **operational preparation for counsel**. It lists product facts, file exhibits, and open questions.

It is **not** legal advice. It does **not** assert that the product is or is not compliant with COPPA, GDPR, CCPA, or any other law. Counsel must form legal conclusions from jurisdiction, audience, and business model.

Do not copy product marketing or fundraising language from this queue as if it were a legal certification.

### Engineering gate (2026-07-14) — not counsel sign-off

Production private athlete onboarding **fails closed** until operator-configured document versions are set:

| Env var | Role |
|---------|------|
| `LEGAL_PRIVACY_VERSION` | Current Privacy document version |
| `LEGAL_TERMS_VERSION` | Current Terms document version |
| `LEGAL_APPROVED_AT` | ISO timestamp when counsel-supplied docs were loaded into config |
| `LEGAL_APPROVED_BY` | Operator/counsel contact label (internal; not rendered as “legally approved”) |

Placeholder `/privacy` and `/terms` pages remain available and must say **pending legal review** when unset. Marketing homepage and anonymous football preview stay available. Configuring these vars is **not** a compliance claim and does **not** close counsel items below.

---

## How to use

1. Founder packages exhibits (linked paths below) for counsel.  
2. Counsel answers open questions and supplies Privacy/Terms/consent language.  
3. Engineering implements **additive** product surfaces after legal language lands — without architecture replacement unless a later prompt authorizes it.  
4. Cross-check retention/deletion SOP gaps in [`DATA_RETENTION_AND_DELETION.md`](./DATA_RETENTION_AND_DELETION.md) and URL exposure in [`PUBLIC_DATA_EXPOSURE_AUDIT.md`](./PUBLIC_DATA_EXPOSURE_AUDIT.md).

### Priority tags

| Tag | Meaning |
|-----|---------|
| `before youth beta` | Needed before onboarding real youth athletes with durable data |
| `before public marketing` | Needed before broad consumer marketing of data collection |
| `before fundraising materials reuse` | Needed before reusing decks/pages for external fundraising |

### Suggested owners

| Owner | Role |
|-------|------|
| Founder | Business facts, counsel engagement, public claim decisions |
| Eng | Exhibit packaging, implementation after counsel text |
| Counsel | Legal conclusions and policy language |

---

## Ranked queue

### 1. Privacy Policy (published product notice)

| Field | Content |
|-------|---------|
| **Priority** | `before youth beta` · `before public marketing` |
| **Owner** | Counsel (draft) · Founder (facts) · Eng (page + links) |
| **Product facts** | `/privacy` exists as a product transparency page. When `LEGAL_*` is unset it labels **pending legal review** (placeholder). Production private save fails closed until `LEGAL_PRIVACY_VERSION` (+ Terms peers) are set to non-placeholder values. Demand CRM PRD assumes a published privacy policy for some opt-in narratives. |
| **Exhibits** | `src/app/privacy/page.tsx`; `src/lib/privacy/legal-documents.ts`; `docs/SAFETY_AND_TRUST_RULES.md`; `docs/FOOTBALL_LEAD_MAGNET_FUNNEL.md`; `src/components/football/FootballSaveBoardPanel.tsx`; `docs/DEMAND_VALIDATION_CRM_PRD.md`; retention inventory in `DATA_RETENTION_AND_DELETION.md` |
| **Open questions for counsel** | What categories of data, purposes, processors, retention periods, and contact method for privacy requests must appear? Which jurisdictions apply to a US football recruiting demo vs future multi-state youth users? |
| **Engineering after counsel** | Replace placeholder body with counsel text; set `LEGAL_PRIVACY_VERSION` / approval env; keep links from `/`, `/football`, intake, and save flows. |

### 2. Terms of Service

| Field | Content |
|-------|---------|
| **Priority** | `before youth beta` · `before public marketing` |
| **Owner** | Counsel · Founder · Eng |
| **Product facts** | `/terms` placeholder exists (pending legal review when unset). Private save requires Terms acknowledgement of the current `LEGAL_TERMS_VERSION`. Accounts remain largely demo/`DEMO_ATHLETE_ID`-scoped; collaboration tokens exist. |
| **Exhibits** | `src/app/terms/page.tsx`; `src/lib/privacy/legal-documents.ts`; `docs/SUPPORT_TEAM_PERMISSIONS.md`; `src/app/invite/[token]/page.tsx`; passport share routes; `docs/STAKEHOLDER_INVITATION_DESIGN.md` |
| **Open questions for counsel** | What terms apply to athletes, parents/guardians, coaches, and operators? How should capability URLs (invite/share/session IDs) be treated? Limitation of liability and “no recruiting outcomes” disclaimers — counsel wording vs current safety copy? |
| **Engineering after counsel** | Replace placeholder body; set `LEGAL_TERMS_VERSION` + approval env; keep save-time acknowledgement checkpoint. |

### 3. Youth / guardian consent model

| Field | Content |
|-------|---------|
| **Priority** | `before youth beta` |
| **Owner** | Counsel · Founder · Eng |
| **Product facts** | Durable consent events (file store `.data/privacy`) record Privacy + Terms versions, timestamp, youth path, guardian ack, age gate. Guardian path remains self-asserted checkbox (not verified parental identity). Progressive `guardianPathAcknowledged` still local. Schema `consent_records` exists; runtime file store is primary. |
| **Exhibits** | `src/lib/privacy/store.ts`; `src/app/actions/privacy-actions.ts`; `src/lib/football-lead-magnet/anonymous-store.ts`; `src/db/schema/privacy.ts`; `docs/PROGRESSIVE_PROFILE_RULES.md`; `docs/SUPPORT_TEAM_PERMISSIONS.md` §9 |
| **Open questions for counsel** | When is parental consent required for this product’s data practices? What constitutes verifiable consent vs acknowledgment? May a guardian checkbox alone gate high-school paths? What must be logged and retained? |
| **Engineering after counsel** | Keep versioned consent ledger; add guardian auth/linking if counsel requires verification; keep draft-only and share-safe allowlists. |

### 4. Under-13 product posture

| Field | Content |
|-------|---------|
| **Priority** | `before youth beta` |
| **Owner** | Counsel · Founder |
| **Product facts** | Self-attested under-13 blocks durable save/share. Under-13 self-service remains unavailable unless counsel-approved handling is configured (none today). DOB is banned/scrubbed rather than collected for gating. Contact engine forbids private minor/parent scraping. |
| **Exhibits** | `src/lib/privacy/age-gate.ts`; `docs/SAFETY_AND_TRUST_RULES.md` (minor data handling); `docs/PROGRESSIVE_PROFILE_RULES.md`; `tools/football-contact-engine/docs/PUBLIC_USE_POLICY.md`; `tools/football-contact-engine/docs/PLAYER_OUTREACH_RULES.md` |
| **Open questions for counsel** | Should the product block under-13 users, allow only with verified parental consent, or avoid collecting under-13 data entirely? What age signal is legally appropriate if DOB is not collected? |
| **Engineering after counsel** | Additive block or guardian-only path matching counsel posture — no inventing DOB collection without explicit design. |

### 5. Retention periods

| Field | Content |
|-------|---------|
| **Priority** | `before youth beta` · `before public marketing` |
| **Owner** | Counsel · Founder · Eng |
| **Product facts** | No published retention schedule. Contact lake policy prefers marking stale/unusable over deleting historical rows. Session, graph, passport, support-team, and analytics stores have different lifetimes (see retention doc). |
| **Exhibits** | [`DATA_RETENTION_AND_DELETION.md`](./DATA_RETENTION_AND_DELETION.md); `tools/football-contact-engine/docs/STALE_CONTACT_HANDLING.md`; `src/db/schema/*` |
| **Open questions for counsel** | Recommended retention for sessions, audit events, share tokens, guardian data, demo feedback, and operator contact-lake exports? Conflicts between “do not delete historical contacts” and parent deletion requests? |
| **Engineering after counsel** | Encode retention jobs only after SLAs exist; start with operator SOP. |

### 6. Deletion and export SLAs

| Field | Content |
|-------|---------|
| **Priority** | `before youth beta` |
| **Owner** | Counsel · Founder · Eng |
| **Product facts** | No user-facing deletion or export request product. Soft revoke exists for support-team links; passport share revoke UI is missing. |
| **Exhibits** | [`DATA_RETENTION_AND_DELETION.md`](./DATA_RETENTION_AND_DELETION.md); `src/lib/support-team/engine.ts`; passport share schema/status |
| **Open questions for counsel** | Response timelines, identity verification for parents/athletes, scope of export bundle, exceptions for legal holds / fraud / contact lake, and how to describe the process in Privacy Policy. |
| **Engineering after counsel** | Additive request intake + audited fulfillment workflow. |

### 7. Focus-group / research recording consent

| Field | Content |
|-------|---------|
| **Priority** | `before public marketing` (before recorded research with minors) |
| **Owner** | Counsel · Founder |
| **Product facts** | Safety rules require guardian consent for focus-group recordings of minors; research plan tracks `minor_safety` / `data_privacy` barriers. |
| **Exhibits** | `docs/SAFETY_AND_TRUST_RULES.md`; `docs/FOCUS_GROUP_RESEARCH_PLAN.md` |
| **Open questions for counsel** | Consent form language, recording retention, release for investor clips, and when minor assent is required in addition to guardian consent. |
| **Engineering after counsel** | Usually off-platform forms; if product stores research media, additive storage rules. |

### 8. Demand CRM / outreach opt-in language

| Field | Content |
|-------|---------|
| **Priority** | `before public marketing` · `before youth beta` (if CRM stores youth-adjacent contacts) |
| **Owner** | Counsel · Founder |
| **Product facts** | Founder Demand CRM is draft-only, opted for documented/explicit opt-in in PRD; route labeled internal but not auth-gated. Contact engine: public institutional contacts only; no bulk auto outreach; no private minor/parent scraping. |
| **Exhibits** | `docs/DEMAND_VALIDATION_CRM_PRD.md`; `docs/SAFETY_AND_TRUST_RULES.md`; `tools/football-contact-engine/docs/PLAYER_OUTREACH_RULES.md`; `src/app/founder/demand-crm/page.tsx` |
| **Open questions for counsel** | What “documented opt-in” language is acceptable? May event attendance imply contact? How to describe draft-only human send in notices? |
| **Engineering after counsel** | Keep draft-only; align CRM copy and operator SOPs to counsel text; protect founder routes (ops). |

### 9. Investor and marketing claims review

| Field | Content |
|-------|---------|
| **Priority** | `before fundraising materials reuse` · `before public marketing` |
| **Owner** | Counsel (as needed) · Founder |
| **Product facts** | Engineering already bans outcome/medical/compliance guarantees and maintains an investor evidence registry. This item is counsel review of fundraising/marketing language, not a substitute for the claim audit. |
| **Exhibits** | `docs/INVESTOR_CLAIM_AUDIT.md`; `docs/INVESTOR_EVIDENCE_REGISTRY.md`; `docs/SAFETY_AND_TRUST_RULES.md`; `src/lib/athlete-houze/safety.ts`; `/investors` |
| **Open questions for counsel** | Any securities or advertising-law sensitivity around pilot metrics, fundraising ask, “not yet proven” labels, or demo pricing? |
| **Engineering after counsel** | Continue registry-enforced narrative; no fictional live metrics. |

### 10. Cookie / analytics / local-storage disclosure

| Field | Content |
|-------|---------|
| **Priority** | `before public marketing` |
| **Owner** | Counsel · Eng |
| **Product facts** | No third-party analytics SDKs found. Football analytics use scrubbed sessionStorage buffers. Progressive/football resume may use browser storage. No cookie consent banner (and no auth cookies today). |
| **Exhibits** | `src/lib/football-lead-magnet/analytics.ts`; `docs/FOOTBALL_LEAD_MAGNET_FUNNEL.md`; [`TRUST_AND_SAFETY_REVIEW.md`](./TRUST_AND_SAFETY_REVIEW.md) §§17, 23 |
| **Open questions for counsel** | Is disclosure required for first-party sessionStorage product analytics / resume? What language if third-party analytics are added later? |
| **Engineering after counsel** | Update Privacy Policy; only add banners if counsel requires; scrub any new trackers. |

### 11. Capability URL and public route exposure

| Field | Content |
|-------|---------|
| **Priority** | `before youth beta` |
| **Owner** | Counsel (risk framing) · Eng (mitigations) · Founder (risk acceptance while demo-only) |
| **Product facts** | Most dashboard/founder routes lack HTTP auth; session/share/invite tokens are capability URLs. robots.txt is crawl hygiene, not access control. See exposure audit. |
| **Exhibits** | [`PUBLIC_DATA_EXPOSURE_AUDIT.md`](./PUBLIC_DATA_EXPOSURE_AUDIT.md); `src/middleware.ts`; `src/app/robots.ts`; `docs/FOOTBALL_BETA_COMPLETION_AUDIT.md` §11 |
| **Open questions for counsel** | How should Privacy/Terms describe “anyone with the link” access for share/invite/session URLs? Any notice obligations while operator dashboards remain URL-public during demos? |
| **Engineering after counsel** | Auth / allowlists before real youth data; shorten token lifetime; revoke UX. |

### 12. International / out-of-jurisdiction athletes

| Field | Content |
|-------|---------|
| **Priority** | `before public marketing` (if international pathways are marketed) |
| **Owner** | Counsel · Founder |
| **Product facts** | Contact-engine and opportunity graph include international pathway concepts; product positioning is US football-leaning for beta. |
| **Exhibits** | `tools/football-contact-engine/` athlete templates (international pathway); ecosystem/opportunity docs |
| **Open questions for counsel** | Is the product restricted to US persons for beta? Any cross-border transfer notices if EU/UK persons use `/football`? |
| **Engineering after counsel** | Geo or eligibility copy gates if required. |

---

## Exhibit packing checklist (founder)

- [ ] Latest `TRUST_AND_SAFETY_REVIEW.md` summary matrix  
- [ ] `DATA_RETENTION_AND_DELETION.md` data-class table  
- [ ] `PUBLIC_DATA_EXPOSURE_AUDIT.md` hotspot list  
- [ ] Screenshots of `/football` save consent UI and recruiting privacy box  
- [ ] Investor safety banner + claim audit excerpt  
- [ ] Contact-engine PUBLIC_USE + PLAYER_OUTREACH rules  
- [ ] Statement of intended beta audience (US HS football families vs under-13 / international)  
- [ ] Current production posture (mutations flags, custom domain status from `RELEASE-CHECKLIST.md` / `SITE-HANDOFF.md`)

---

## Out of scope for counsel (engineering-owned)

These remain engineering/ops items unless counsel asks to review:

- Zod validation coverage  
- React output escaping  
- Env kill-switches (`ENABLE_DEMO_MUTATIONS`, etc.)  
- Draft-only outreach implementation  
- Passport allowlist correctness  
- Claim string scanners in tests  

Engineering should still implement counsel-required product surfaces without weakening these controls.

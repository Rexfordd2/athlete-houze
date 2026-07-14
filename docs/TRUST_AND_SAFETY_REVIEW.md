# Trust and Safety Review — Youth Athlete Audit

**Audit date:** 2026-07-14  
**Scope:** Documentation-only review of youth-athlete trust, privacy, and production-hardening surfaces before production changes.  
**Rules applied:** `docs/SAFETY_AND_TRUST_RULES.md`, `docs/FOOTBALL_BETA_DEVELOPMENT_RULES.md`, contact-engine safety docs, visibility/permissions design docs.  
**Related status:** Phase 12 — Youth privacy + production hardening is **Not started** (`docs/FOOTBALL_BETA_EXECUTION_STATUS.md`).

## Update — 2026-07-14 Phase 12 soft hardening

Additive product hardening landed (env soft-gates, Privacy/Terms placeholders, consent + DSAR queues, share revoke, rate limits). Classifications below reflect post-hardening state. Counsel-owned policy text remains **legal review**. No COPPA/GDPR compliance claims.

| Area | Post-hardening classification |
|------|-------------------------------|
| Age-band capture | **pass** (cohort) · chronological via self-attest age gate |
| Under-13 handling | **pass** (product block) · **legal review** (counsel posture) |
| Guardian-aware accounts | **pass** (gates + durable consent mirror) · auth still demo |
| Consent | **pass** (durable `.data/privacy` + schema) · **legal review** (elements) |
| Privacy policy / Terms | **pass** (placeholder routes + links) · **legal review** (body) |
| Data-use explanations | **pass** (privacy page + intake/football links) · **legal review** |
| Deletion / export request | **pass** (operator queue UI) · **legal review** (SLA) · no auto-delete |
| Share revocation | **pass** |
| Access control / operator routes | **pass** (ENABLE_OPERATOR_UI / token soft gates; not full auth) |
| Rate limits | **pass** (in-memory on public capability APIs) |
| CSRF / secure cookies | **pass** (N/A cookie-less; documented) |
| parse-existing | **pass** (production blocked) |
| Database identifiers / ownership | **pass** (allowlisted athlete mutations) |
| Internal paths | **pass** (opaque CTA labels) |

---

**Companion docs:**

| Doc | Purpose |
|-----|---------|
| [`LEGAL_REVIEW_QUEUE.md`](./LEGAL_REVIEW_QUEUE.md) | Counsel-facing questions and exhibits |
| [`DATA_RETENTION_AND_DELETION.md`](./DATA_RETENTION_AND_DELETION.md) | Data-class inventory and deletion/export gaps |
| [`PUBLIC_DATA_EXPOSURE_AUDIT.md`](./PUBLIC_DATA_EXPOSURE_AUDIT.md) | Public route/API exposure matrix |

---

## Classification legend

| Classification | Meaning |
|----------------|---------|
| **pass** | Matches documented safety rules and current tests for intended demo / private-pilot use |
| **fix before beta** | Gap that matters before onboarding **real youth athletes** (beyond fictional demo seed) |
| **legal review** | Policy/language owned by counsel — product facts only in this audit |
| **later hardening** | Important after controlled private beta with env gates; not the first youth blocker |

Some areas carry **two** classifications (product fix + counsel language).

---

## Executive summary

Claims controls, draft-only outreach, recruiting PII stripping, Passport share-safe projections, and demo feedback sanitization are mature and test-backed.

The beta blockers for real youth athletes are: no HTTP authentication, no durable guardian consent ledger, no Privacy Policy / Terms product surfaces, no deletion or export request paths, Passport share-link revoke UI missing, and operator/dashboard routes reachable by URL alone.

Phase 12 is the planned home for consent/privacy additive work. Until that lands, treat public deployments as **investor/demo-safe only** when env mutation flags stay off and no real minor PII is stored.

---

## Area-by-area findings

### 1. Age-band capture

| Field | Content |
|-------|---------|
| **Finding** | Age bands are recruiting **cohort** labels derived from `currentLevel` + `gradYear`, not chronological age. `AgeBand` includes `u14`, but `deriveAgeBand()` never returns `u14`. DOB is scrubbed/banned on intake paths, not collected as a first-class athlete field. |
| **Classification** | **pass** (cohort derivation) · **fix before beta** (if chronological / under-13 decisions are required before youth beta) |
| **Evidence** | `src/lib/progressive-profile/age-band.ts`, `src/lib/progressive-profile/types.ts`, `docs/PROGRESSIVE_PROFILE_RULES.md` |
| **Residual risk** | High-school `gradYear` paths are treated as youth without birthdate verification. |
| **Recommended next step** | Additive explicit age-band / guardian mark (documented as future `u14` product mark); do not invent DOB collection without counsel + Phase 12 design. |

### 2. Under-13 handling

| Field | Content |
|-------|---------|
| **Finding** | No COPPA or under-13 string matches in application code. `u14` exists in types/labels; progressive rules say public share for U14 waits on Phase 12 consent. Contact-engine policies ban scraping private minor/parent contact. |
| **Classification** | **fix before beta** · **legal review** |
| **Evidence** | `docs/PROGRESSIVE_PROFILE_RULES.md`, `docs/SAFETY_AND_TRUST_RULES.md` (minor data handling), `tools/football-contact-engine/docs/PUBLIC_USE_POLICY.md` |
| **Residual risk** | Product cannot distinguish under-13 from older youth; self-asserted checkboxes are not age verification. |
| **Recommended next step** | Product posture decision with counsel (block / guardian-only / no under-13 accounts), then additive gates — see legal queue. |

### 3. Guardian-aware accounts

| Field | Content |
|-------|---------|
| **Finding** | Drizzle `guardians` table and `users.role` include `guardian`. Product today uses self-asserted guardian path acknowledgment (`guardianPathAcknowledged` / `guardianAcknowledged` in client/local state). Support-team role `guardian` exists in the collaboration engine. No verified parental identity or HTTP guardian login. |
| **Classification** | **fix before beta** |
| **Evidence** | `src/db/schema/core.ts`, `src/lib/progressive-profile/profile-state.ts`, `src/lib/football-lead-magnet/anonymous-store.ts`, `src/lib/support-team/permissions.ts`, `docs/SUPPORT_TEAM_PERMISSIONS.md` |
| **Residual risk** | Any checkbox can be checked by a minor; schema rows are not an account product. |
| **Recommended next step** | Additive guardian auth/link flow authorized under Phase 12; keep acknowledge-only UX labeled until then. |

### 4. Consent

| Field | Content |
|-------|---------|
| **Finding** | Consent is product acknowledgment (privacy checkbox on football save; guardian path ack; progressive `minor_saving_or_sharing_profile` trigger). No durable server consent ledger, versioned policy acceptance, or Phase 12 consent tables. |
| **Classification** | **fix before beta** · **legal review** |
| **Evidence** | `src/components/football/FootballSaveBoardPanel.tsx`, `src/lib/progressive-profile/triggers.ts`, `docs/FOOTBALL_LEAD_MAGNET_FUNNEL.md` |
| **Residual risk** | localStorage acknowledgments are not auditable proof of informed consent. |
| **Recommended next step** | Additive consent records after counsel defines required elements; preserve draft-only and share-safe rules. |

### 5. Privacy policy

| Field | Content |
|-------|---------|
| **Finding** | No `/privacy` route, no `PRIVACY.md`, no published privacy policy page. Demand CRM PRD references a published privacy policy for implied opt-in — product does not ship one. In-product privacy reassurance copy exists on intake/football surfaces. |
| **Classification** | **fix before beta** · **legal review** |
| **Evidence** | Route inventory / docs search; `src/components/recruiting-board/RecruitingIntakeForm.tsx` (`PrivacyReassuranceBox`); `docs/DEMAND_VALIDATION_CRM_PRD.md` |
| **Residual risk** | Users cannot read a durable privacy notice before sharing youth data. |
| **Recommended next step** | Counsel draft → additive public page + links from intake/football/save flows. |

### 6. Terms

| Field | Content |
|-------|---------|
| **Finding** | No `/terms` route or Terms of Service document in the repo. |
| **Classification** | **fix before beta** · **legal review** |
| **Evidence** | Docs/app route search (absent) |
| **Residual risk** | No enforceable product terms surface for beta users. |
| **Recommended next step** | Counsel draft → additive `/terms` + acceptance checkpoint when accounts exist. |

### 7. Data-use explanations

| Field | Content |
|-------|---------|
| **Finding** | Partial: privacy reassurance boxes, safety banners, football funnel privacy rules, investor disclaimers, recruiting safety copy. Not a complete, counsel-approved data-use notice covering all stores (graph, sessions, contact lake, feedback). |
| **Classification** | **later hardening** for copy polish · **legal review** for formal notice · **fix before beta** if youth beta collects durable PII without a notice |
| **Evidence** | `docs/SAFETY_AND_TRUST_RULES.md`, `src/lib/athlete-houze/safety.ts`, football lead-magnet docs |
| **Residual risk** | Operators may describe data use inconsistently across surfaces. |
| **Recommended next step** | Align product strings to Privacy Policy once drafted; keep “Momentum, not magic” and banned-claim rules. |

### 8. Deletion request

| Field | Content |
|-------|---------|
| **Finding** | No user-facing deletion request flow, API, or SOP product. Contact-engine docs honor removal/do-not-contact and prefer marking stale over deleting historical lake rows. Support-team/share soft-revoke exists for collaboration links only. |
| **Classification** | **fix before beta** · **legal review** |
| **Evidence** | Search of `src/` (absent DSAR); `tools/football-contact-engine/docs/STALE_CONTACT_HANDLING.md`; [`DATA_RETENTION_AND_DELETION.md`](./DATA_RETENTION_AND_DELETION.md) |
| **Residual risk** | Operators have no standard path to fulfill a parent deletion ask for app-stored athlete data. |
| **Recommended next step** | Document operator SOP, then additive request + audit trail under Phase 12. |

### 9. Export request

| Field | Content |
|-------|---------|
| **Finding** | No user-facing data export / portable copy request. Passport share and progressive projections are views, not subject-access exports. |
| **Classification** | **fix before beta** · **legal review** |
| **Evidence** | Search of `src/` (absent); retention companion doc |
| **Residual risk** | Same as deletion — no durable response path for families. |
| **Recommended next step** | Define export bundle from Athlete Graph + passport + sessions after counsel sets SLA. |

### 10. Invitation revocation

| Field | Content |
|-------|---------|
| **Finding** | Support-team engine supports invite expire/revoke/supersede and audits actions. Runtime persistence is `.data/support-team` JSON; migration `0016` exists but is not the primary prod path. Mutations gated by `assertDemoMutationAllowed`. No HTTP identity beyond demo athlete. |
| **Classification** | **pass** (engine behavior) · **later hardening** (DB-backed durability + auth binding) |
| **Evidence** | `src/lib/support-team/engine.ts`, `src/app/actions/support-team-actions.ts`, `src/lib/support-team/support-team.test.ts`, `src/db/migrations/0016_support_team_collaboration.sql` |
| **Residual risk** | File store + demo athlete ID limit multi-athlete ops trust. |
| **Recommended next step** | Keep revoke semantics; bind to authenticated principals when Phase 8/12 authorize auth. |

### 11. Role removal

| Field | Content |
|-------|---------|
| **Finding** | `changeLinkRole` and `revokeLink` exist; guardian may revoke coach/trainer on youth paths (permission helper). Audited. Same persistence/auth caveats as invitation revocation. |
| **Classification** | **pass** (engine) · **later hardening** (auth + durable store) |
| **Evidence** | `src/lib/support-team/engine.ts`, `src/lib/support-team/permissions.ts` |
| **Residual risk** | Role ceilings are pure helpers; HTTP still demo-scoped. |
| **Recommended next step** | Preserve least-privilege matrices in `docs/SUPPORT_TEAM_PERMISSIONS.md` when enforcing auth. |

### 12. Share revocation

| Field | Content |
|-------|---------|
| **Finding** | `passport_share_links` status includes `revoked` / `expired`. Resolve path rejects non-`active` tokens. Create + list UI exist; **no revoke writer/API/UI** found. |
| **Classification** | **fix before beta** |
| **Evidence** | `src/db/schema/passport.ts`, `src/lib/passport/get-passport-by-share-token.ts`, `src/lib/passport/create-passport-share-link.ts`, `src/components/passport/PassportShareLinksPanel.tsx` |
| **Residual risk** | Leaked or outdated share tokens stay usable until expiry (if set) or manual DB update. |
| **Recommended next step** | Additive `revokePassportShareLink` service + API/action + UI; keep read-path rejection tests. |

### 13. Passport allowlist

| Field | Content |
|-------|---------|
| **Finding** | Graph → passport allowlist requires `visibility === share_safe_passport`, `approvalStatus === approved`, and not archived. Share-token views return sanitized projections. Audience scopes deny-by-default for passport_share. |
| **Classification** | **pass** |
| **Evidence** | `src/lib/athlete-graph/passport-allowlist.ts`, `src/lib/athlete-graph/visibility.ts`, passport share resolve + tests |
| **Residual risk** | Content safety depends on correct visibility/approval writes upstream. |
| **Recommended next step** | Preserve allowlist in all new passport surfaces; add revoke UX (§12). |

### 14. Audit logs

| Field | Content |
|-------|---------|
| **Finding** | Athlete Graph audit writer with PII key redaction; support-team audit events (invite/revoke/role_change/operator_access) with token redaction tests. Not a platform-wide security/access audit for every dashboard hit. |
| **Classification** | **pass** (feature audit helpers) · **later hardening** (coverage + durable auth actors) |
| **Evidence** | `src/lib/athlete-graph/audit.ts`, `src/lib/support-team/engine.ts`, progressive-foundation + support-team tests |
| **Residual risk** | Unauthenticated page views are not attributed to real users. |
| **Recommended next step** | Extend sensitive-read auditing when auth exists; keep redact helpers. |

### 15. Rate limits

| Field | Content |
|-------|---------|
| **Finding** | No application rate limiting on public APIs (recruiting build, resume, share, football game-plan, parse-existing). Provider-level OpenAI retry mentions only. |
| **Classification** | **later hardening** for demo-readonly · **fix before beta** if mutating builds are enabled for unknown public traffic |
| **Evidence** | API route inventory under `src/app/api/`; absence of rate-limit middleware |
| **Residual risk** | Session/build endpoints can be hammered; cost and DoS-adjacent load. |
| **Recommended next step** | Additive limits on build/resume/share/game-plan before opening mutations publicly. |

### 16. CSRF

| Field | Content |
|-------|---------|
| **Finding** | No CSRF tokens, double-submit cookies, or SameSite session cookie pattern found. Mutations rely on env flags (`ENABLE_DEMO_MUTATIONS`, etc.), not browser session auth cookies. |
| **Classification** | **later hardening** while cookie-less · **fix before beta** when cookie sessions ship |
| **Evidence** | `src/middleware.ts` (www→apex only); grep for CSRF/cookies in `src/` |
| **Residual risk** | Low today for cookie CSRF; rises immediately if auth cookies are added without CSRF defense. |
| **Recommended next step** | Bundle CSRF with any auth-cookie introduction; do not treat env flags as CSRF protection. |

### 17. Secure cookies

| Field | Content |
|-------|---------|
| **Finding** | No httpOnly / Secure / SameSite session cookie usage in app source for auth. Client uses localStorage/sessionStorage for football analytics and some progressive/football resume state. |
| **Classification** | **pass** (no insecure auth cookies found) · **later hardening** when sessions move server-side |
| **Evidence** | Middleware + storage usage in football lead-magnet / progressive profile |
| **Residual risk** | Browser storage is XSS-accessible; not an auth secret store. |
| **Recommended next step** | Prefer httpOnly Secure SameSite cookies for any future auth tokens. |

### 18. Input validation

| Field | Content |
|-------|---------|
| **Finding** | Widespread Zod (and related) validation on mutating recruiting, passport, agents, GTM/pilot, intake, graph observation paths. |
| **Classification** | **pass** |
| **Evidence** | API routes under `src/app/api/`; lib schema modules; colocated tests |
| **Residual risk** | New routes without Zod can bypass the pattern. |
| **Recommended next step** | Keep Zod mandatory on all new mutating endpoints. |

### 19. Output encoding

| Field | Content |
|-------|---------|
| **Finding** | React default escaping used for UI. Production client errors use redaction helpers. No systematic `dangerouslySetInnerHTML` inventory required for this pass beyond noting residual XSS risk if introduced. |
| **Classification** | **pass** |
| **Evidence** | `redactProductionError` / `redactErrorForClient` in `src/lib/dev/mvp-guards.ts`; React components |
| **Residual risk** | Future HTML injection surfaces. |
| **Recommended next step** | Avoid raw HTML; lint/review any intentional HTML rendering. |

### 20. Access control

| Field | Content |
|-------|---------|
| **Finding** | No end-user AuthN/AuthZ middleware. Dashboard layout is chrome-only. Identity for many surfaces is hard-coded `DEMO_ATHLETE_ID`. Visibility and support-team permission helpers are pure filters — not HTTP ACL. Middleware only redirects `www` → apex. |
| **Classification** | **fix before beta** |
| **Evidence** | `src/middleware.ts`, `src/app/dashboard/layout.tsx`, `src/lib/constants` (`DEMO_ATHLETE_ID`), `docs/FOOTBALL_BETA_COMPLETION_AUDIT.md` §11, [`PUBLIC_DATA_EXPOSURE_AUDIT.md`](./PUBLIC_DATA_EXPOSURE_AUDIT.md) |
| **Residual risk** | Anyone with a URL (and DB-connected deploy) can view demo athlete / operator UIs. |
| **Recommended next step** | Additive auth authorized explicitly before treating dashboard as private; until then keep mutations off in public deploys. |

### 21. Secrets

| Field | Content |
|-------|---------|
| **Finding** | `.env.example` / `.env.demo.example` use placeholders. `docs/SECRET_ROTATION_NOTICE.md` records historical credential exposure risk. Proof/package tests assert placeholders. Local `.env.local` must stay untracked. |
| **Classification** | **pass** (example hygiene) · **later hardening** (ops rotation discipline) |
| **Evidence** | `.env.example`, `docs/SECRET_ROTATION_NOTICE.md`, `src/lib/proof-package/proof-package.test.ts` |
| **Residual risk** | Accidental commit of real secrets; Worker secret skew. |
| **Recommended next step** | Follow rotation notice before external demos; never commit `.env.local`. |

### 22. PII in logs

| Field | Content |
|-------|---------|
| **Finding** | Demo feedback sanitization; recruiting job log scrubbers; deployment `redactStringForLogs` / `containsSecretLeak`; graph audit PII key redaction; support-team audit token redaction. Dev health can expose operational counts when enabled. |
| **Classification** | **pass** (helpers + tests) · **later hardening** (platform log review for Worker SSR) |
| **Evidence** | `src/lib/demo/sanitize-demo-feedback.ts`, `src/lib/deployment/redact-runtime-config.ts`, `src/lib/athlete-graph/audit.ts` |
| **Residual risk** | Seed/console logs of athlete IDs; unredacted exception text in non-production. |
| **Recommended next step** | Keep redactors mandatory on any new persistence/logging paths. |

### 23. PII in analytics

| Field | Content |
|-------|---------|
| **Finding** | No PostHog/GA/Segment/etc. in app source. Football lead-magnet analytics are privacy-conscious local/session buffers with scrub (`trackFootballEvent`). GTM naming is Go-To-Market proof dashboards, not tag managers. |
| **Classification** | **pass** |
| **Evidence** | `src/lib/football-lead-magnet/analytics.ts`, `src/lib/football-lead-magnet/types.ts`, tests |
| **Residual risk** | Future third-party analytics without scrub will reintroduce PII risk. |
| **Recommended next step** | If third-party analytics are added, extend scrub + counsel cookie disclosure. |

### 24. Medical claims

| Field | Content |
|-------|---------|
| **Finding** | Banned: injury proof, prevents injury, medical advice / clinical guarantees. Safe language allows “recovery support” / return-to-training organization. Enforced via `BANNED_CLAIMS` and broader guarantee regexes + tests. |
| **Classification** | **pass** |
| **Evidence** | `src/lib/athlete-houze/safety.ts`, `docs/SAFETY_AND_TRUST_RULES.md`, safety / pitch-deck / external QA scanners |
| **Residual risk** | New marketing pages outside the tested corpus. |
| **Recommended next step** | Run claim scanners on every new public surface. |

### 25. Recruiting guarantees

| Field | Content |
|-------|---------|
| **Finding** | Banned outcome guarantees; recruiting safety copy states the product does not promise offers, scholarships, or replies; draft-only outreach. |
| **Classification** | **pass** |
| **Evidence** | `BANNED_CLAIMS`, `src/lib/demo/types.ts` (`hasUnsafeGuaranteeLanguage`), recruiting UI safety copy |
| **Residual risk** | Outcome-adjacent marketing tone (e.g. “Free Football Recruiting Game Plan”) needs continued pairing with disclaimers. |
| **Recommended next step** | Keep “Momentum, not magic”; avoid “Get Recruited” on public surfaces. |

### 26. Public contact exposure

| Field | Content |
|-------|---------|
| **Finding** | Client recruiting packages strip emails/phones/parent contacts and block `mailto:`/`tel:` outreach URLs (`safety-gates.ts`). Contact lake lives under `tools/football-contact-engine/outputs/` (operator tooling). UI previews use public institutional sources / placeholders. |
| **Classification** | **pass** (app path) |
| **Evidence** | `src/lib/recruiting-board/safety-gates.ts`, contact-engine PUBLIC_USE / CONTACT_DATA_SAFETY docs |
| **Residual risk** | Unguarded `parse-existing` can surface gated packages from on-disk engine output if deployed with those files. |
| **Recommended next step** | Guard or disable `parse-existing` in production; never static-serve the lake. |

### 27. Operator route protection

| Field | Content |
|-------|---------|
| **Finding** | `/founder/demand-crm`, GTM/pilot/deployment dashboards labeled internal/operator but **not** auth-gated. Support-team `requireOperatorAccessAudit` is application-role audit on demo athlete, not HTTP auth. |
| **Classification** | **fix before beta** |
| **Evidence** | `src/app/founder/demand-crm/page.tsx`, dashboard operator pages, `src/lib/support-team/engine.ts`, exposure audit |
| **Residual risk** | URL knowledge = operator UI access when DB is connected. |
| **Recommended next step** | Auth or network allowlist before real operator data; until then mock-only + mutations off. |

### 28. Demo data

| Field | Content |
|-------|---------|
| **Finding** | Demo banners, fictional school labeling, `isDevDemo` flags, walkthrough safety reminders. Seed uses named demo athlete and some real university names as targets (called out in prior completion audit). |
| **Classification** | **pass** (labeling patterns) · **later hardening** (reduce real-institution confusion) |
| **Evidence** | `/demo/contact-tools`, investor proof `publicDisplayPermission`, `docs/FOOTBALL_BETA_COMPLETION_AUDIT.md` §11 |
| **Residual risk** | Presenting seed as live traction; mixing real youth into `DEMO_ATHLETE_ID` surfaces. |
| **Recommended next step** | Never store real minors under the hard-coded demo ID; keep Demo labels. |

### 29. Internal paths

| Field | Content |
|-------|---------|
| **Finding** | Client-facing modules embed repo-relative paths (e.g. contact-lake CSV path strings in football opportunity graph / investor source citations). Information disclosure of layout, not file contents. |
| **Classification** | **later hardening** |
| **Evidence** | `src/lib/athlete-houze/football-opportunity-graph.ts`, investor proof source fields |
| **Residual risk** | Aids attackers mapping operator tooling. |
| **Recommended next step** | Replace client-facing path constants with opaque labels. |

### 30. Database identifiers

| Field | Content |
|-------|---------|
| **Finding** | UUIDs for sessions, athletes, share tokens appear in URLs/client responses by design (capability URLs). No secondary ownership check. |
| **Classification** | **pass** for demo capability model · **fix before beta** for ownership binding when real athletes exist |
| **Evidence** | Recruiting/football session APIs, passport share routes |
| **Residual risk** | Shared or leaked UUID = shared board. |
| **Recommended next step** | Bind session/passport mutations to authenticated owners. |

### 31. Stack traces

| Field | Content |
|-------|---------|
| **Finding** | Production-oriented redaction for client errors; engine public errors scrub stacks/paths/tokens; tests reject `stack` fields on some schemas. Dev may leak fuller messages. |
| **Classification** | **pass** |
| **Evidence** | `src/lib/dev/mvp-guards.ts`, session-store HTTP helpers, engine error tests |
| **Residual risk** | Enabling writable demo mode on shared environments. |
| **Recommended next step** | Keep `ENABLE_DEMO_MUTATIONS=false` on public Workers. |

### 32. Testimonials

| Field | Content |
|-------|---------|
| **Finding** | No dedicated testimonial components found. Investor materials instruct not to invent LOIs/interviews. |
| **Classification** | **pass** |
| **Evidence** | `docs/INVESTOR_CLAIM_AUDIT.md`, `src/data/investor-proof.ts`, narrative rules |
| **Residual risk** | Sales decks outside the registry. |
| **Recommended next step** | Route all public social proof through evidence registry. |

### 33. Investor claims

| Field | Content |
|-------|---------|
| **Finding** | Evidence-controlled `/investors` presentation; claim inventory with `publicDisplayPermission`; “not yet proven” labels; safety banners. Fundraising ask vs ARR distinguished in materials. |
| **Classification** | **pass** |
| **Evidence** | `docs/INVESTOR_CLAIM_AUDIT.md`, `docs/INVESTOR_EVIDENCE_REGISTRY.md`, `src/data/investor-proof.ts` |
| **Residual risk** | Live pitch improvisation treating demo $ as traction. |
| **Recommended next step** | Keep registry as source of truth; no fictional live metrics (Phase 9 rule). |

---

## Summary matrix

| Area | Classification |
|------|----------------|
| Age-band capture | pass (cohort) · fix before beta (chronological) |
| Under-13 handling | fix before beta · legal review |
| Guardian-aware accounts | fix before beta |
| Consent | fix before beta · legal review |
| Privacy policy | fix before beta · legal review |
| Terms | fix before beta · legal review |
| Data-use explanations | fix before beta (if durable PII) · legal review · later hardening |
| Deletion request | fix before beta · legal review |
| Export request | fix before beta · legal review |
| Invitation revocation | pass · later hardening |
| Role removal | pass · later hardening |
| Share revocation | fix before beta |
| Passport allowlist | pass |
| Audit logs | pass · later hardening |
| Rate limits | later hardening / fix before beta if public mutations |
| CSRF | later hardening / fix before beta with cookies |
| Secure cookies | pass (none) · later hardening with auth |
| Input validation | pass |
| Output encoding | pass |
| Access control | fix before beta |
| Secrets | pass · later hardening |
| PII in logs | pass · later hardening |
| PII in analytics | pass |
| Medical claims | pass |
| Recruiting guarantees | pass |
| Public contact exposure | pass |
| Operator route protection | fix before beta |
| Demo data | pass · later hardening |
| Internal paths | later hardening |
| Database identifiers | pass (demo) · fix before beta (ownership) |
| Stack traces | pass |
| Testimonials | pass |
| Investor claims | pass |

---

## Top blockers before real youth beta

1. HTTP access control for dashboard / founder / GTM / pilot surfaces  
2. Durable guardian/consent model (counsel + engineering)  
3. Privacy Policy and Terms product surfaces  
4. Deletion and export request paths + operator SOP  
5. Passport share-link revoke product path  
6. Production mutation/parse-existing gates confirmed off for public Workers  

---

## What already meets the bar for demo / investor use

- Banned medical and recruiting-guarantee claims with tests  
- Draft-only outreach; no auto email/SMS send from MVP  
- Recruiting client PII stripping and contact-lake sourcing rules  
- Passport share-safe allowlist + token sanitize  
- Football privacy-conscious analytics scrub  
- Demo feedback and audit payload redaction helpers  

---

## Rollback / documentation only

These four docs are additive documentation. Rollback = delete or revert the doc files. No application code, migrations, or env changes were made in this audit pass.

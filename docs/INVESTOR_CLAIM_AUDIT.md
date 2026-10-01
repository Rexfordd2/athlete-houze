# Investor Claim Audit

**Audit date:** 2026-07-14  
**Registry:** [`src/data/investor-proof.ts`](../src/data/investor-proof.ts)  
**Human registry:** [`docs/INVESTOR_EVIDENCE_REGISTRY.md`](INVESTOR_EVIDENCE_REGISTRY.md)

Classifies every inspected investor claim. Disposition:

| Disposition | Meaning |
|-------------|---------|
| **keep** | Safe to keep on public surfaces as currently worded (or registry equivalent) |
| **rephrase** | Keep idea; wording must stay readiness/momentum language (already public-safe) |
| **omit** | Do not surface as investor traction |
| **non-public** | Evidence exists but must not appear on public investor UI |
| **Not yet proven** | Explicit gap / unavailable metric |

---

## 1. `/investor-package` banner

| Claim | Disposition | Proof type | Notes |
|-------|-------------|------------|-------|
| Static investor summary; no invented revenue/waitlist/partner traction | **keep** | `live_product` | Required honesty gate |

## 2. `STATIC_INVESTOR_PROOF` narrative

| Claim | Disposition | Proof type | Notes |
|-------|-------------|------------|-------|
| Problem (invisibility / scattered proof) | **keep** | `still_validating` | Positioning; not quantified |
| Family pain | **keep** | `still_validating` | Buyer-safe |
| Solution (AI Growth Staff) | **rephrase** caution | `still_validating` | Brand language ≠ live AI production |
| Growth Sprint wedge | **keep** | `still_validating` | Strategy; multi-cohort unproven |
| Why now | **keep** | `still_validating` | Market context |
| Trust line “Momentum, not magic.” | **keep** | `verified_internal_build` | Canonical safety copy |
| Moat = Athlete Graph | **keep** | `still_validating` | Thesis; density unproven |
| Public-safe closing line | **keep** | `verified_internal_build` | Uses Recruiting-Ready |

## 3. MVP modules (listed on investor package)

| Module | Disposition | Proof type | Notes |
|--------|-------------|------------|-------|
| Athlete Graph | **keep** | `verified_internal_build` | Schema complete; prod migrate not applied |
| Momentum Scores | **keep** | `verified_internal_build` | Built helpers; predictive validity open |
| Autopilot Plan | **keep** | `verified_internal_build` | Local build; prod dashboard 500 |
| Athlete Passport | **keep** | `still_validating` | Explicit mock |
| Recruiting Board | **keep** | `verified_internal_build` | Private-pilot ready |
| Football Opportunity Graph | **keep** | `verified_internal_build` | Capability; no lake dump |
| Recruiter Contact Engine | **keep** | `verified_internal_build` | Tooling capability only |
| Coach Outreach Drafts | **keep** | `verified_internal_build` | Draft-only |
| Ecosystem Demo | **keep** | `still_validating` | Future-state — not live |
| Investor Package | **keep** | `live_product` | Live on workers.dev |

## 4. Current proof / limitations / milestones

| Claim | Disposition | Proof type | Notes |
|-------|-------------|------------|-------|
| Static MVP shell with public-safe demos | **keep** | `live_product` | workers.dev |
| Ecosystem map with **14** modules | **keep** | `verified_internal_build` | Count matches `ECOSYSTEM_MODULES`; mockup |
| Fictional passport + recruiter mocks | **keep** | `still_validating` | Honestly labeled fiction |
| Limitations (no payments/auth/email/SMS/live AI; no auto outreach; DB optional; no certifications) | **keep** | `verified_internal_build` | Accurate non-goals |
| Proof plan bullets | **keep** | `still_validating` | Forward plan only |
| First evidenced pilot metrics | **Not yet proven** | `still_validating` | |
| Outreach validated with pilot families | **Not yet proven** | `still_validating` | |

## 5. Traction / CRM metrics

| Claim | Disposition | Proof type | Notes |
|-------|-------------|------------|-------|
| Waitlist signups | **Not yet proven** | `still_validating` | No invented count |
| Partner pipeline revenue | **Not yet proven** | `still_validating` | Not traction |
| Paid founding packages | **Not yet proven** | `still_validating` | |
| Repeatable cohort retention | **Not yet proven** | `still_validating` | |
| Partner interest / LOIs / pilots / interviews / conversions / QR scans | **Not yet proven** | `still_validating` | From `demand-crm.ts` |

## 6. Home `InvestorSection`

| Claim | Disposition | Proof type | Notes |
|-------|-------------|------------|-------|
| Tagline + moat + wedge bullets | **keep** | `still_validating` | Narrative |
| Seed ask **~$300K** | **keep** with notes | `still_validating` | **Fundraising ask only — not revenue** |
| EST. 2023 | **keep** | `still_validating` | Until stronger primary source |
| Use-of-funds sentence | **keep** | `still_validating` | Plan language |

## 7. Deck / pitch alignment gaps

| Claim | Disposition | Notes |
|-------|-------------|-------|
| Agent coverage at scale | **Not yet proven** | |
| Live distribution integrations | **Not yet proven** | |
| Coach-validated fit models | **Not yet proven** | |
| Graph network effects | **Not yet proven** | |
| Repeatable revenue beyond pilot | **Not yet proven** | Never show monetization as evidenced |
| Formal compliance certifications | **Not yet proven** | |
| Internal deck “Get Recruited” (slide 20 image title variant) | **rephrase** on public | Public copy must use Recruiting-Ready |

## 8. Static proof-summary “built” bullets (`getInvestorProofSummaryStatic`)

| Claim | Disposition | Notes |
|-------|-------------|-------|
| Command center built | **non-public** | Prod `/dashboard` 500 |
| Passport share links “built” | **non-public** | Stronger than public “fictional mock” |
| Pilot proof dashboard built | **non-public** | Operator |
| GTM proof dashboard built | **non-public** | Operator |

## 9. Demo seeds (must never be traction)

| Claim | Disposition | Notes |
|-------|-------------|-------|
| `$299` founding package seed | **omit** / **non-public** | Demo Walkthrough Data |
| Target athlete count `25` | **omit** / **non-public** | Demo |
| GTM pipeline `$15k/$5k/$2.5k` seeds | **omit** / **non-public** | Demo; not revenue |

## 10. Operator contact lake

| Claim | Disposition | Notes |
|-------|-------------|-------|
| **680** contacts | **omit** / **non-public** | Stale/operator; never public |
| **156** orgs | **omit** / **non-public** | |
| **24** opportunities | **omit** / **non-public** | |

## 11. Production capability

| Claim | Disposition | Proof type | Notes |
|-------|-------------|------------|-------|
| LIVE on workers.dev; safe to show investors | **keep** | `live_product` | Per SITE-HANDOFF |
| athletehouze.com live | **Not yet proven** | `still_validating` | DNS blocked — do not share |
| Production `/dashboard` healthy | **Not yet proven** | `still_validating` | HTTP 500 in status log |

## Violations found in existing copy (for future UI rebuild)

None require immediate UI edits in this phase (UI unchanged by design). Watch items for rebuild:

1. Do not promote proof-summary “built” dashboard bullets onto `/investor-package` without production evidence.
2. Do not display contact-lake counts.
3. Do not display demo-seed dollars as traction.
4. Keep seed ask labeled as ask, never ARR/revenue.
5. Keep ecosystem “14 modules” tied to mockup context.

## Outcome

Registry rows and tests encode the classifications above. Phase 11 UI rebuild should read **only** `getPublicInvestorClaims()` (or an equivalent filter) and continue to omit non-public rows.

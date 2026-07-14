# Investor Evidence Registry

**Source of truth:** [`src/data/investor-proof.ts`](../src/data/investor-proof.ts)  
**Audit companion:** [`docs/INVESTOR_CLAIM_AUDIT.md`](INVESTOR_CLAIM_AUDIT.md)  
**Verified as of:** 2026-07-14  
**UI status:** Canonical investor UI is `/investors` ([`InvestorPresentation`](../src/components/investor/InvestorPresentation.tsx)). Legacy `/investor-package` redirects to `/investors`.

## Purpose

Centralize every investor-facing claim with evidence metadata before rebuilding presentation UI (Football Beta Phase 11).

Every claim supports:

| Field | Meaning |
|-------|---------|
| `id` | Stable claim ID |
| `label` | Human-readable name |
| `value` | Displayable value (or `Not yet proven`) |
| `source` | File, route, or doc citation |
| `verifiedDate` | ISO date of last verification |
| `environment` | `local` \| `workers.dev` \| `production` \| `docs` \| `operator_tooling` \| `n/a` |
| `proofType` | `live_product` \| `verified_internal_build` \| `still_validating` |
| `publicDisplayPermission` | Whether a future public UI may show the claim |
| `notes` | Caveats and classification rationale |

## Proof types

| Type | Use when |
|------|----------|
| `live_product` | Confirmed deployable investor-safe surface (typically workers.dev public routes) |
| `verified_internal_build` | Exists in repo / QA’d locally; not production-proven as public traction |
| `still_validating` | Narrative, fundraising ask, gaps, mocks, or unmet evidence |

## Rules (enforced in tests)

- No unsupported numbers on public claims
- No stale contact-lake counts on public claims
- No revenue hypothesis as traction
- No demo described as live
- No future feature described as live
- Private / operator-only evidence stays `publicDisplayPermission: false`
- Unavailable evidence uses value **`Not yet proven`**

## Helpers

- `getPublicInvestorClaims()` — UI-safe subset
- `getNonPublicInvestorClaims()` — operator/demo/internal rows
- `assertPublicClaimsPermitted(BANNED_CLAIMS)` — schema + public guards
- `REQUIRED_NON_PUBLIC_CLAIM_IDS` — contact lake + demo-seed ids that must stay private

## Snapshot (counts)

Run tests or inspect the module for authoritative counts. Approximate registry shape at authorship:

- Public narrative / modules / limitations / Not-yet-proven rows: majority of public set
- Production: workers.dev **live**; `athletehouze.com` and production `/dashboard` **Not yet proven**
- Seed ask `~$300K`: public, `still_validating`, explicitly **not revenue**
- Contact lake 680 / 156 / 24: **non-public**
- Demo pilot/GTM dollar seeds: **non-public**

## Related surfaces (unchanged)

| Surface | Role |
|---------|------|
| `/investor-package` | Static honest summary (`AthleteHouzeInvestorPage`) |
| `/investor-deck` | 20-slide image viewer |
| `/#investor` | Home briefing + seed ask + lead form |
| `/dashboard/pilot-proof`, `/dashboard/gtm-proof` | Internal evidence dashboards |

## Safety references

- `docs/SAFETY_AND_TRUST_RULES.md`
- `docs/UPDATED_PITCH_DECK_ALIGNMENT.md`
- `SITE-HANDOFF.md` (workers.dev safe; apex blocked)
- `docs/FOOTBALL_BETA_DEVELOPMENT_RULES.md` Phase 11

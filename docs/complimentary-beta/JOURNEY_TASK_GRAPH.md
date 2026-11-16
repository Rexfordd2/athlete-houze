# Complimentary beta journey — engineering task graph

Baseline: `main` at `fa62b98c1ca3661e2b5bace936cdbddc5b4ffee8`.

This file is an engineering task graph for the private complimentary journey. It is not the canonical operating-state record. Chief of Staff remains the only writer of that record. Nothing here authorizes a production release, a migration, a payment, or wider beta access.

## Examined pull requests

| PR | Head | Against current `main` | Decision |
| --- | --- | --- | --- |
| #34 First-time wayfinding | `cursor/athlete-first-wayfinding` @ `353ae4d` | Draft. Base is `8553295`. Merge state dirty. | Do not merge. Reuse only the first-run rule: one action, no competing queue, when no board work, saved actions, or waiting review exist. |
| #64 Companion copy | `codex/launch-copy-readiness-20261113` @ `60eccd7` | Clean against `fa62b98`. One paragraph. | Reuse the paragraph. Do not treat companion apps as ready for saved progress. |
| #58 Consent-scoped partners | `cursor/partner-consent-connections-20261027` @ `08c0dfd` | Draft. Base is `cursor/unified-athlete-houze-ux-20261018`, not `main`. | Do not merge and do not port the migration. |

## Tasks

### T1 — One first action, and truthful companion copy

- Depends on: nothing.
- Repo paths: `src/components/athlete-houze/AthleteOverviewHome.tsx`, `src/app/dashboard/page.tsx`, `src/components/next-step/NextStepCard.tsx`, `src/lib/athlete-experience/first-action.ts`, `src/components/athlete-houze/ecosystem-home/AppClustersSection.tsx`.
- Acceptance: a profile with no saved board, no saved Autopilot action, no Proof Sprint case, and nothing awaiting review sees one Home action labeled Start here. A reload failure, a saved action, a case, or a later recruiting stage still shows the return-visit queue. The public apps introduction does not say companions can be used on their own today.
- Risk: low. Display only. No schema, auth, payment, or outreach change.
- Status: on this branch, commit `430ed33`.

### T2 — Authenticated journey proof

- Depends on: T1, an isolated preview, and synthetic Clerk identities. No real athlete rows.
- Repo paths: `e2e/p3-qa/journeys.spec.ts`, `e2e/canonical-setup.spec.ts`, `e2e/user-a-ownership.spec.ts`, `e2e/user-b-denial.spec.ts`.
- Acceptance: synthetic athlete A creates one canonical profile, saves intake, sees the single first action, returns to the next saved action, and cannot read athlete B. A guardian on A can open the family summary. A second account cannot.
- Risk: high if pointed at production data. Blocked here: no Clerk testing secret is present, and this run does not deploy.
- Status: preview host exists and is behind Vercel's login page. `scripts/probe-hosted-release.ts` reports that as one blocked result. A login page is not acceptance. Production traffic is unchanged.

### T3 — Athlete-facing source labels

- Depends on: T2 only for hosted proof. The code audit can proceed on fixtures.
- Repo paths: `src/lib/recruiting-board/recommendation-eligibility.ts`, `src/lib/recruiting-board/safety-gates.ts`, `src/lib/launch-fulfillment/evidence.ts`.
- Acceptance: `source_reported` and `fallback_only` stay visibly unverified. A FitMap deliverable note that omits verified or unverified is refused. No new source is marked connected without a scoped round trip.
- Risk: medium. Mislabeling evidence is a product-integrity defect. Do not weaken existing refusal tests.
- Status: behavior already exists in the decision layer. Athlete-facing copy still needs a fixture audit before any change.

### T4 — Human-reviewed result the family can read

- Depends on: T2.
- Repo paths: `src/app/dashboard/parent-summary/page.tsx`, `src/lib/launch-fulfillment/lifecycle.ts`, `src/lib/autopilot/complete-action.ts`.
- Acceptance: an approved deliverable shows its source, reviewer, and status to the owning athlete and an authorized guardian. A coach or a second account does not receive it. Completion still requires review when the action says so.
- Risk: medium. Privacy and review integrity. Operator surfaces stay behind their existing gates.
- Status: not started. `src/lib/guardian-account/family-onboarding.ts` still refuses production persistence. Do not open that writer in this graph.

### Held

- PR #58 and any partner-consent migration.
- Live billing, coach outreach, and production deploys.
- Companion products advertised as connected.

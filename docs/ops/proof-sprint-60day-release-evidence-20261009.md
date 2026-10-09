# Proof Sprint / 60-Day Trial — Release Gate Evidence (2026-10-09)

**Decision: NO-GO** for bundled companion trial sale.  
**Partial GO** only for describing the $150 in-person Proof Sprint deliverables as staged in Athlete Houze code, with companion premium access remaining **conditional / not provisioned**.

This run does **not** authorize merge, production deploy, live charges, or real athlete trials.

## Working SHAs and branches

| Repo | Branch | SHA | Notes |
|------|--------|-----|-------|
| Athlete Houze | `cursor/proof-sprint-60day-gates-f5f6` (from `feat/offline-proof-sprint-60day-access-20261008` @ `fd3c734`) | see git after push | Durable trial lifecycle added |
| NIL Roster | local `cursor/nil-enrollment-local-verify-f5f6` (from `fix/nil-opportunity-source-revision-20261008` @ `df14451`) | `df14451` + uncommitted ledger-patch | **Cannot push** (403) |
| Vanta | n/a | n/a | **Repo inaccessible** to this agent |

## Sanitized environment fingerprints

| System | Fingerprint | Classification |
|--------|-------------|----------------|
| Athlete Houze Neon | host `ep-spring-base-atxgcqmq-pooler…`, db `athlete_houze_football_beta_preview`, project `athlete-houze-beta-preview` | PASS non-production (`PREVIEW_DATABASE_ASSERTION=confirmed_non_production`) |
| Athlete Houze production refuse | `ep-rough-shadow-adoal8x9-pooler…` / `neondb` | Not used |
| Clerk | `sk_test_` / `pk_test_` | PASS test mode |
| NIL disposable Postgres | `127.0.0.1:55432`, image `public.ecr.aws/supabase/postgres:17.11.0.004` | PASS disposable; production ref `duuvyyvfqbzozuhzlbek` refused |
| NIL GoTrue/PostgREST via `supabase start` | DbSetupError during schema init | BLOCKED |
| Vanta Supabase | production ref `puwjpnmlfwaxtrjtxxsj` | NOT RUN (no repo/env) |

## Official suite results

### Athlete Houze

| Check | Result | Evidence |
|-------|--------|----------|
| typecheck | PASS | `/opt/cursor/artifacts/ah-typecheck.log` |
| lint | PASS (0 errors, pre-existing warnings) | `/opt/cursor/artifacts/ah-lint.log` |
| vitest | PASS — 2611 passed, 1 skipped | `/opt/cursor/artifacts/ah-full-vitest.log` |
| production build | PASS | `/opt/cursor/artifacts/ah-build.log` |
| preview migration 0039 | PASS — tables + `proof_sprint_trial` plan seed | `/opt/cursor/artifacts/ah-preview-0039-migrate.log` |
| Authenticated browser journeys | NOT RUN | No E2E passwords; emails only injected |

### NIL Roster (local patch apply)

| Check | Result | Evidence |
|-------|--------|----------|
| unit tests | PASS — 293 passed | `/opt/cursor/artifacts/nil-unit-tests.log` |
| typecheck (`verify:lint`) | PASS | `/opt/cursor/artifacts/nil-typecheck.log` |
| `build:public` | see follow-up log | `/opt/cursor/artifacts/nil-build-public.log` |
| disposable SQL migrations incl. enrollment outbox | PASS | local `nil-pg-disposable` |
| Live GoTrue signup + PostgREST RLS round-trip | BLOCKED | `supabase start` DbSetupError |
| Push / update PR #10 | BLOCKED | GitHub 403 for `cursor[bot]` |

### Vanta

| Check | Result |
|-------|--------|
| Clone / PR #17 inspection | BLOCKED — `Rexfordd2/Vanta` 404 for this token |
| Trusted-role verification | NOT RUN |
| Legacy role reconciliation | NOT RUN |
| Partner acknowledgment issuance | NOT RUN |

## Acceptance matrix (Gates A–G)

| Gate | Requirement | Status | Notes |
|------|-------------|--------|-------|
| A1 | AH preview DB ≠ production | PASS | Neon preview project + assertion |
| A2 | Clerk test config | PASS | `sk_test` / `pk_test` |
| A3 | Vanta disposable Auth/PostgREST | BLOCKED | No Vanta repo access |
| A4 | NIL disposable Auth/PostgREST | BLOCKED | DB migrations only; GoTrue/PostgREST CLI failed |
| A5 | Two synthetic athlete families + guardians | NOT RUN | No Clerk passwords / operator browser session |
| B1 | Free intake without auto complimentary enrollment | PASS (unit) | Commercial eligibility + free-scan independence tests |
| B2 | Pending paid package + $150 receipt idempotency | PASS (unit/code) | Operator actions exist; browser NOT RUN |
| B3 | Guardian/adult consent before sale | PASS (unit/code) | Youth guardian flags required |
| B4 | Operator acceptance starts 72h clock | PASS (unit/code) | Not payment-alone |
| B5 | Six deliverables + 20-min review | PASS (unit/code) | Browser NOT RUN |
| B6 | Deposit/comp ≠ fully paid | PASS (unit) | |
| C1 | Vanta trusted-role (no user_metadata.role authz) | BLOCKED | Repo inaccessible |
| C2 | Legacy role reconciliation (no bulk promote) | BLOCKED | |
| C3 | Consented athlete pairing + assessment save | BLOCKED | |
| C4 | Durable Vanta acknowledgment | PARTIAL | AH receive API + ledger added; Vanta issuer missing |
| D1 | Independent GoTrue onboarding | BLOCKED | CLI stack failed |
| D2 | Ownership RLS policies | PASS (SQL applied + unit contracts) | Live RLS session NOT RUN |
| D3 | One-use pairing + signed S2S | PARTIAL | Ledger-patch applied locally; cannot push; live redeem NOT RUN |
| D4 | Opportunity A→B→A distinct revisions | PASS (unit) | Live PostgREST NOT RUN |
| D5 | Consented evidence into AH Intelligence | NOT RUN | Needs live pairing |
| E1 | Durable trial state machine | PASS (code+unit+migration) | `pending→awaiting_partner_proof→active→expired` + revoke/fail |
| E2 | Activate only with payment+consent+accept+both acks | PASS (unit) | End-to-end DB activation NOT RUN (partner acks unavailable) |
| E3 | 60-day exclusive expiry, no auto-renewal | PASS (unit) | |
| E4 | Refund/revoke/consent-withdraw | PASS (unit) | Integrated partner revoke NOT RUN |
| E5 | No automatic customer charge | PASS | No Stripe checkout; offline only |
| F1 | Family A/B isolation | NOT RUN | Needs two synthetic families |
| F2 | Unauthorized coach / sibling / replay / self-edited role | NOT RUN / BLOCKED | Role path needs Vanta |
| G1 | Full suites + evidence matrix | PARTIAL | This document; browser journeys missing |
| G2 | Founder merge/deploy approval | NOT REQUESTED | HOLD preserved |

## What this run implemented (Athlete Houze)

- Additive migration `0039_proof_sprint_trial_lifecycle.sql` (partner acknowledgments + trial activations + plan seed)
- Pure lifecycle evaluator `src/lib/launch/trial-lifecycle.ts` + tests
- Authoritative evidence loader, partner HMAC ack ingest, activation/revoke store
- Operator actions `activateProofSprintTrialAction` / `revokeProofSprintTrialAction`
- API `POST /api/integrations/proof-sprint/partner-acknowledgment`
- Preview migrator `scripts/preview-db-migrate-0039.ts`
- `PROOF_SPRINT_PREMIUM_TRIAL.provisioned` remains `false`

## Precise remaining actions for GO

1. **Grant Cloud Agent access to `Rexfordd2/Vanta`** (PR #17 branch) and a disposable non-`puwjpnmlfwaxtrjtxxsj` Supabase project (or working local stack).
2. **Grant write access to `Rexfordd2/nil-biz-matcher`** so the ledger-patch enrollment path can be committed to a PR; fix or provide a working disposable GoTrue+PostgREST (CLI currently fails with DbSetupError / Realtime migrate pool timeout).
3. Provide **Clerk test passwords** (or magic-link harness) for two synthetic families + operator to run Gates B/F authenticated browser journeys.
4. Complete Vanta trusted-role reconciliation (issue #18) without bulk-promoting `user_metadata.role`.
5. Run live partner acknowledgment issuance → AH activation → 60-day expiry/revoke two-family isolation.
6. Founder human review of this matrix before any merge/deploy.

## Rollback

- Athlete Houze: revert commits on `cursor/proof-sprint-60day-gates-f5f6`; trial tables are additive and unused until operator activation; revoke any `proof_sprint_trial` `access_grants` rows if ever issued.
- NIL: local-only patch; nothing pushed.
- Vanta: no changes.

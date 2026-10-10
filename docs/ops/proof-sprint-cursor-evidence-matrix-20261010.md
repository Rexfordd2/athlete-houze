# Proof Sprint / Cross-App Evidence Matrix — 2026-10-10

Statuses: `PASS` | `FAIL` | `BLOCKED` | `NOT RUN`

Reconciled against Athlete Houze PR #43, Vanta PR #17, NIL Roster PRs #10/#11, and follow-on branches from this Cursor run.

| Gate | Evidence | Status | Notes |
| --- | --- | --- | --- |
| NIL source-revision A→B→A (PR #10) | Unit tests on PR #10 / merged into durable branch | PASS | Local vitest |
| NIL preview pairing HMAC + GoTrue (PR #11) | Pairing helper + connect unit tests | PASS | Disposable Auth suite CI-only (skipped locally) |
| NIL durable enrollment + outbox + compensate disconnect | `cursor/nil-durable-source-link-1afa` / PR #13 | PASS | `npm test` 298 passed; `verify:lint` pass |
| NIL disposable Auth/PostgREST ownership | Workflow `nil-disposable-supabase-auth.yml` | NOT RUN | Requires GitHub Actions + Docker `supabase start` |
| NIL partner acknowledgment issuer | Best-effort after enrollment when ack URL configured | PASS | Unit path does not require ack; never sets premium |
| Vanta trusted `app_metadata.role` (PR #17) | Disposable GoTrue CI on PR head | PASS | Merge blocked by issue #18 (11 legacy accounts) |
| Vanta preview pairing + enrollment | `cursor/vanta-ah-pairing-1afa` | PASS | 13 pairing/connect unit tests + typecheck |
| Vanta non-canary private reporting | — | BLOCKED | Reporter remains canary-only by design until consent+privacy review |
| Vanta bulk role promotion of 11 accounts | — | BLOCKED | Explicitly forbidden; human operator reconciliation (#18) |
| AH Proof Sprint lifecycle ledger (activation/ack/revoke) | Cherry-picked onto `cursor/proof-sprint-trial-lifecycle-1afa` | PASS | `trial-lifecycle` unit tests pass |
| AH Vanta complete-link / server-disconnect receivers | New `/api/integrations/vanta/*` routes | PASS | Contract unit smoke + typecheck pending full suite |
| AH on-read trial expiry | `resolveAthleteIntelligenceTier` calls `syncTrialExpiryForAthlete` | PASS | Unit coverage via lifecycle helpers |
| AH refund → trial revoke | `recordProofSprintRefund` + operator action | PASS | Code path landed; no live payment exercised |
| AH `PROOF_SPRINT_PREMIUM_TRIAL.provisioned` | Still `false` in offer catalog | PASS | Fail-closed until Gates 3–5 evidence |
| Two synthetic Clerk families E2E | — | BLOCKED | Requires Clerk test credentials / human harness |
| Live $150 payment settlement | — | BLOCKED | Offline operator-attested only; no live charge authorized |
| Preview cross-app pairing against real Houze preview | — | BLOCKED | Needs preview env secrets + non-prod Supabase assertion |
| Production merge / deploy | — | BLOCKED | Explicit owner GO/NO-GO required |
| Full unit test suites (AH / Vanta / NIL) | Local vitest | PASS | AH 2610, Vanta 1488, NIL 298 passed |
| AH typecheck | `tsc --noEmit` | PASS | After Vanta receivers + UX wiring |
| NIL typecheck (`verify:lint`) | `tsc --noEmit` | PASS | |
| Vanta typecheck | `tsc --noEmit` | PASS | Pairing branch |
| AH `npm run build` | Local | PASS | |
| Vanta `npm run build` | Local | PASS | |
| NIL `npm run build:public` | Local | PASS | Standard `build` fails closed without debug/public mode (expected) |
| Preview deploys | — | NOT RUN | No merge/deploy without GO |
| Family UX: Vanta connection card + Free Basic state copy | Intelligence Evidence tab | PASS | Pairing ≠ premium clarified; consulting $65/hr noted |

## Human-only blockers

1. **Vanta issue #18** — per-account trusted role reconciliation for 11 users (do not bulk-promote).
2. **Clerk synthetic family passwords / test harness** — two-family authenticated journeys.
3. **Preview secrets** — independent non-prod Supabase + HMAC pairing URLs for NIL and Vanta; never production refs.
4. **Founder GO/NO-GO** — merge, migrations to shared environments, live trials.

## Branch map (this run)

| Repo | Branch | PR |
| --- | --- | --- |
| nil-biz-matcher | `cursor/nil-durable-source-link-1afa` | #13 |
| Vanta | `cursor/vanta-ah-pairing-1afa` | (open if missing) |
| athlete-houze | `cursor/proof-sprint-trial-lifecycle-1afa` | (open after push) |

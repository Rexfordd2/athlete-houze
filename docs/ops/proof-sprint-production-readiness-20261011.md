# Proof Sprint cross-app production readiness — 2026-10-11

**Disposition: NO-GO.** This file is a source-and-environment evidence index, **not** a production deployment authorization.

## Commercial and access invariants
- Athlete Houze Basic and the public GameSpeed experience are free.
- Guided $150 Proof Sprint is paid in person with an included review; consulting beyond the review is $65/hour.
- The proposed Vanta + NIL Roster + Athlete Houze Intelligence companion trial is 60 consecutive days only after verified consent, settled receipt, approved case, independently authenticated partner accounts and durable signed partner acknowledgments.
- No online automated $150 charge; no auto-renewal. Premium trial provisioned remains **false** until true Gates 3–5 evidence exists.

## Current code evidence

| Gate | Result | What actually passed |
| --- | --- | --- |
| AH source and access grant safeguards | PASS at previous head | [AH CI 37961164060](https://github.com/Rexfordd2/athlete-houze/actions/runs/37961164060); new Clerk QA preflight source changes require latest-head CI |
| Vanta trusted Supabase Auth | PASS at previous head | [Vanta source CI 38196957359](https://github.com/Rexfordd2/Vanta/actions/runs/38196957359); latest isolated Auth job must be inspected separately |
| NIL real local GoTrue, PostgREST and two-user ownership | PASS at earlier head | [NIL run 37963247694](https://github.com/Rexfordd2/nil-biz-matcher/actions/runs/37963247694); AH receiver acknowledgment was **mocked** |
| Vanta invitation role stamping | CODE CHANGED / NOT YET CROSS-APP PROVEN | [Vanta PR #17](https://github.com/Rexfordd2/Vanta/pull/17): no successful enrollment report if trusted Auth role update fails |
| Clerk synthetic family fixture | NOT RUN | Current AH branch includes `scripts/check-clerk-qa-users.mjs` (required mode is read-only, test-instance only). Development keys and distinct accounts must be added to the isolated test environment. |
| Signed real three-app pairing and durable Vanta/NIL permissions | BLOCKED | No complete real two-family roundtrip and no coordinated non-production service configuration |
| Exact 60-day activation, expiry, revocation and refund/consent rollback across all apps | NOT RUN | No real partner acknowledgments or authorized premium grants |
| Founder merge/migrate/live launch approval | BLOCKED | Separate evidence review required |

## Read-only Vanta production Auth finding — issue #18

Aggregate database audit found 11 legacy accounts with `user_metadata.role=athlete` and no trusted app_metadata role:
- 7 have **no** corresponding application profile;
- 4 have athlete profiles but no active team membership or accepted invitation in the examined records;
- 0 have an editable claim of coach or admin within this affected group.

Do **not** infer that any of these eleven should be granted an athlete, coach or admin role. Each record requires private independent review of owner/enrollment and guardian consent where applicable, with a specific approved corrective action (e.g. invitation/re-enrollment). No production Auth metadata change was made as part of this audit. No personal identifiers belong in CI or GitHub documentation.

## Preview environment metadata (presence/scope only; no decrypted values)

Inspected Vercel environment metadata on 2026-10-11:

- Athlete Houze project `prj_LaLBookIyWM346GsKzDqYb670bfT`: isolated Preview Clerk + Neon configuration is currently **scoped to a different branch** (`cursor/ecosystem-external-task-handoff`). Current Proof Sprint branch `feat/offline-proof-sprint-60day-access-20261008` has no verified full branch-scoped private preview configuration.
- NIL project `prj_h2A1iIMWow5RMu3qTPyrR9NTnZEy`: separate older preview branches have Supabase environment entries, but current pairing branch `feat/verified-nil-athlete-pairing-preview-20261009` has none verified. Production Supabase URLs/keys must not be copied into preview.
- Vanta current production Supabase project ref: `puwjpnmlfwaxtrjtxxsj`. No current-branch disposable hosted Supabase preview is verified.
- Never paste HMAC secrets, Clerk keys, Supabase service-role secrets or private DB URLs into a PR, GitHub issue or chat.

## Exact next acceptance tasks

1. **Cursor/operator:** in an approved multi-repo Cloud Agent environment, configure isolated non-production Neon + Clerk and independently disposable NIL/Vanta Supabase GoTrue/PostgREST. Prove backend/database fingerprints differ from production.
2. **Cursor/operator:** provision 3 distinct test-instance Clerk accounts (athlete A, adult/guardian B and coach C) and a second genuinely separate family. No real minors. There are no reusable production passwords. `@clerk/testing/playwright` uses existing development test users by email and ticket sign-in, so passwords need not be shared in chat. Run `AH_AUTHENTICATED_ACCEPTANCE=required node scripts/check-clerk-qa-users.mjs` as an initial read-only identity check.
3. **Cursor:** wire current preview-only NIL/Vanta pairing HMAC endpoints with matching nonproduction server-only secrets. Each independent source must verify its own Auth session. Source-owned consent + target ownership, nonce/replay and time restrictions are mandatory.
4. **Cursor:** execute true signed partner ACK, persisted enrollment, source A→B→A updates, Intelligence projection, 60-day activation/expiry/revoke, and two-family cross-app isolation. Collect trace IDs, status/denial codes and redacted CI evidence.
5. **Operator/founder:** privately review each of Vanta's eleven accounts. Do not bulk copy role claims. Obtain explicit approval for individual production role changes and any live merge/migration/deploy or paid trial launch.

## Release safety

Draft pull requests remain separate:
- [Athlete Houze #43](https://github.com/Rexfordd2/athlete-houze/pull/43)
- [Vanta #17](https://github.com/Rexfordd2/Vanta/pull/17)
- [NIL Roster #10](https://github.com/Rexfordd2/nil-biz-matcher/pull/10)
- [NIL Roster #11](https://github.com/Rexfordd2/nil-biz-matcher/pull/11)

**Unsupervised customer software usage is not yet authorized.** Real cross-app owner checks, two-family consent and durable grant evidence are required first. Continue software work on preview branches, but do not process real payments or promise premium companion access as provisioned.

# Independent cross-repository release audit — 2026-10-09
Status: **NO-GO** for live 60-day multi-app premium access. This report uses independently observed GitHub CI, source and read-only backend metadata; it is not a substitute for Cursor's private local browser logs.

## Commercial contract
- Free Athlete Houze Basic and public GameSpeed
- Guided Proof Sprint **$150 once, in person**, with its original six deliverables including 20-minute review
- Consulting beyond included review **$65/hour**
- Companion Intelligence / Vanta / NIL Roster premium trial **60 consecutive days**, beginning only on verified activation. **No auto-renewal**.
- All real youth/guardian consent, billing and production controls remain enforced. Premium trial **not** represented as already functioning.

## Connected evidence matrix
| Gate | Status | Evidence | Remaining |
| --- | --- | --- | --- |
| Athlete Houze source and pricing | PASS (code) | PR #43: https://github.com/Rexfordd2/athlete-houze/pull/43 | No real paid case flow proven |
| Athlete Houze latest CI | VERIFY CURRENT HEAD | https://github.com/Rexfordd2/athlete-houze/actions | New tests include fail-closed 60-day grant intervals, athlete scope, atomic one-use NIL pairing |
| NIL source update identity | PASS (CI) | PR #10 https://github.com/Rexfordd2/nil-biz-matcher/pull/10 | Real signed A->B->A round trip NOT RUN |
| NIL preview owned linking | PASS (code / prior CI) | PR #11 https://github.com/Rexfordd2/nil-biz-matcher/pull/11 | Independent GoTrue/PostgREST, entitlement and durable NIL-side ledger still NOT RUN |
| Vanta role claims fix | PASS (CI) | PR #17 https://github.com/Rexfordd2/Vanta/pull/17; workflow 37882226682 SUCCESS | Legacy role-only accounts must be independently reviewed before production |
| Vanta role reconciliation | BLOCKED | https://github.com/Rexfordd2/Vanta/issues/18 | 11 accounts have recognized role only in editable user_metadata; operator review, no bulk promotion |
| Independent Supabase source databases | BLOCKED | Supabase project status listing showed original NIL project INACTIVE and Vanta production ACTIVE_HEALTHY | Need disposable independent GoTrue+PostgREST and non-prod env fingerprints |
| Clerk synthetic guardian/operator browser journey | NOT RUN | Cursor reports missing synthetic Clerk test harness / passwords | Use dev-only Clerk testing helpers, no founder password sharing |
| Partner signed proof + durable 60-day grant | NOT RUN | AH candidate grant helper cannot provision Vanta or NIL independently | Signed source account acknowledgements, immutable ledger, retries, revocation |
| Family A vs B isolation / sibling denial | NOT RUN | No independent local 3-app Auth integration E2E evidence in this review | Real isolated browser, RLS and API negative tests |
| Live settled payment/real-athlete access | NOT RUN | Never approved; production remains untouched | Founder approval only after all other gates pass |

## Code and security observations
1. No platform may grant a premium trial merely because a client says paid, consented or connected. Verify server-side settlement receipt, current real guardian consent and two independent partner access acknowledgements before a durable grant.
2. PR #43 now treats an improperly dated or non-athlete-scoped Proof Sprint grant as ineffective and atomically consumes NIL connect codes before linking. These changes must pass the final CI and be confirmed against isolated DB.
3. NIL Roster public/demo mode must never bypass real pairing Auth. The narrow PR #11 uses source GoTrue `getUser(accessToken)`; sends a server-signed body to the Houze complete-link route; no paid entitlement is issued.
4. PR #11's preview `connect.ts` overlaps a richer yet unapplied Ledger handoff path in `integrations/nil-roster-reporter/ledger-patch/api/integrations/athlete-houze/connect.ts`. Reconcile these before integrating; do **not** deploy both blindly. The existing Ledger handoff covers an outbox, status, disconnect, and database migration and needs isolated schema verification.
5. Current source-level tests are not proof of a live user journey. No missing E2E item is marked PASS.

## Isolated CI and deployment gate
All PRs are drafts. No merge, prod deployment, real payment, production database writes, credential changes, email to minors, mass role migration or premium activation is authorized by this document.

## Human dependencies
- Cursor IDE GitHub app needs independent access to the Vanta and NIL repositories; ChatGPT GitHub app permissions do not transfer to Cursor.
- Cursor must publish `docs/ops/proof-sprint-60day-release-evidence-20261009.md` or share it securely. It was not found on the current AH PR branch when inspected.
- If Cursor lacks Docker, the owner must approve costs and choose an organization before creating any hosted development Supabase projects. Do not silently use original production refs.
- Founder reviews the full PASS/FAIL/BLOCKED matrix before separate merge and deploy decisions.

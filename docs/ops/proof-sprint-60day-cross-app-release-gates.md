# $150 Proof Sprint / 60-Day Companion Trial — Cursor Execution and Release Gates

**State:** HOLD. This document authorizes isolated development and synthetic testing only. It does NOT authorize merges, production deployment, database migrations on live infrastructure, real athlete data sharing, payment processing or changes to paid billing.

## Repositories and owner branches

- Athlete Houze: `Rexfordd2/athlete-houze`; source PR #43; development branch `feat/offline-proof-sprint-60day-access-20261008`. This owns commercial cases, paid receipts, family consent, authoritative trial lifecycle, audit and Intelligence entitlement.
- Vanta: `Rexfordd2/Vanta`; security PR #17, issue #16. This owns independently authenticated training/assessment data, role assignment and scoped trial access.
- NIL Roster: `Rexfordd2/nil-biz-matcher`; reporter PR #10, issue #9. This owns independent NIL accounts, recruiting data and owned opportunity updates.
- The implementation remains **three separate products**. Do not implement shared passwords, cross-site raw sessions or arbitrary Clerk/Supabase JWT reuse.

## Gate 0 — Baseline and state preservation

In Cursor open all three repositories. Read `AGENTS.md`, `CLAUDE.md`, applicable repository safety/docs, deployment pipelines and the PR diffs. Run `git status --short`, `git branch --show-current`, `git rev-parse HEAD` and `git log -1 --oneline` in each. Preserve existing uncommitted changes; no force checkout, stash, reset, rebase or push without inspection. Record known working SHAs and clean-room branch names before modification. Do not change `main`.

## Gate 1 — Three isolated preview backends

Never use Athlete Houze production Neon (`spring-king-25884763`/`neondb`) or production Clerk publishable/secret keys in preview. Earlier preview database names included `athlete_houze_football_beta_preview`, but verify the exact host and DB classification rather than trusting names.

Vanta production Supabase ref is `puwjpnmlfwaxtrjtxxsj`. NIL Roster previous production ref is `duuvyyvfqbzozuhzlbek` (previously inactive). A preview that points to either of those projects is **unsafe** for account creation and writes. Build disposable **non-production** Supabase Auth + PostgREST databases, ideally local CLI Docker stacks if feasible; use distinct db URLs and anon/service keys. Determine the current Supabase CLI commands using `supabase --help`, `supabase db --help`, `supabase migration --help` and `supabase start --help`; do not guess CLI flags.

Run each app's migrations into its own isolated database and confirm tables, RLS, Auth GoTrue and API URLs. Provision two independent synthetic athletes, two independent adults/guardians, a synthetic Vanta coach and an operator. Seed no real minors' data. For each app, save the **redacted** exact service host and database name, migration versions and Auth endpoint status. Block execution immediately if preview/prod host/key fingerprints coincide.

Never set preview `NEXT_PUBLIC_*` values to production secrets. Avoid live Stripe keys. Vanta should have `NEXT_PUBLIC_BILLING_ENABLED=false`; all cross-app reporting remains synthetic and disabled unless enabled solely in the disposable runtime.

## Gate 2 — Legal, athlete identity and operator

- Authenticate synthetic family A and family B via distinct Clerk accounts in Athlete Houze; verify user/athlete relationship tables, parent authorization and account isolation after refresh and return.
- Test minor path explicitly: parent/guardian approval, current privacy/terms versions, youth route, replay rejection, revocation and denied enrollment without consent. Prior production records had privacy/terms acknowledgments but no youth/guardian acknowledgment flags; never upgrade or assume these.
- Verify the authenticated operator unlock session is bound to the correct Clerk subject. Header/operator token must not grant writes without signed-in operator status.
- Confirm free Opportunity Scan and GameSpeed do not create complimentary packages, paid sales or entitlements automatically.
- A pending $150 paid case requires a distinct operator action. An actual or simulated receipt in preview must be idempotent by settlement reference; reject changed/duplicate receipts, refunds, amount mismatch and deposits.
- A simulated settled receipt alone must **not** unlock premium apps. Complete verified intake/consent and explicit operator capacity acceptance before starting the 72-hour fulfillment clock.

## Gate 3 — Vanta access and trustworthy assessments

- Apply PR #17's trusted-role changes in isolated preview first. **Never** authorize using `user_metadata.role`. Production currently includes accounts without trusted `app_metadata.role`; reconcile them individually only after confirming an independent enrolled identity. Never automatically promote self-reported roles. Verify JWT refresh and admin impersonation denial.
- Use a working synthetic coach invitation/athlete enrollment. Verify team membership, ownership, training-save and a reviewed result. Missing or uncertain analysis must be labeled accordingly; do not synthesize movement grades to make tests pass.
- Implement a server-controlled, signed, short-lived, nonce-bound identity-link challenge between the authorized Athlete Houze athlete and independently authenticated Vanta athlete. Guard against replay, guessing, expiry and mismatched ownership.
- Record a durable Vanta-side permission and acknowledgement for the intended single athlete and package. Confirm that the athlete can open only allowed sessions until exact exclusive expiration and that revoke/consent withdrawal blocks access promptly.

## Gate 4 — NIL Roster Auth and verified opportunity round trips

- Complete NIL Roster independent GoTrue sign-up/sign-in using the disposable Supabase instance; prove the workflow uses live PostgREST/RLS rather than a local synthetic `auth.users` fixture or a public demo bypass.
- Implement consented athlete-specific pairing: Athlete Houze issues a one-use expiring challenge to its authenticated owner, NIL Roster redeems it under an independently authenticated athlete account via signed server-to-server request, and the receiver records correct source user ownership. Email or claimed athlete ID alone is not ownership proof. No shared passwords.
- Preserve the synthetic canary as distinct from real enrollment. A canary response, 202 accepted ingest or unresolved report does **not** imply user connected or trial authorized.
- Validate PR #10 revision semantics: send signed A→B→A updates from persisted source row revisions; retrying a revision must be idempotent while a real later A must be preserved. Reject delayed replay, tampering, expired signatures, cross-family records and mismatched source ownership. Require source-side explicit consent.
- Prove event receipt, linked athlete identity, private Graph/Intelligence projection and controlled revocation. Do not leak NIL deal amounts, contracts, sponsor contacts, or sensitive data into public athlete recruiting material.

## Gate 5 — Durable centralized trial lifecycle

In Athlete Houze, implement **operator-only** trial activation when and only when ALL independent evidence is present: one verified full $150 settled payment for this case; matching current adult/guardian consent; accepted Proof Sprint case; Vanta signed acknowledgement; NIL Roster signed acknowledgement; authorized operator review; and both remote accounts actually available.

Server-side state machine must be durable, athlete-scoped and idempotent:
`pending -> awaiting_partner_proof -> active -> expired`, plus `revoked` and `activation_failed`. Record immutable package ID, athlete ID, activated_at, ends_at (60×24 h inclusive of start, exclusive end), proof references and operator audit, without logging secrets. On downstream failure do NOT partially advertise `active`. Persist compensating actions/outbox jobs with retries, idempotency keys and sanitized failure logs.

At expiry/revocation/refund/consent withdrawal, premium Intelligence and both partner premium privileges must be denied. Athlete Houze Basic and approved public GameSpeed remain available and existing private athlete records remain retained according to policy. No automatic renewal or background charge. Test clock travel at T-1ms, T, T+1ms, reconnecting after 60 days, duplicate grants, second sibling/guardian account, and unavailable partner.

All API and server actions must check authorized athlete relationship **before** accessing any trial record. Hiding a component is not sufficient; APIs must never return another athlete's data, receipt or grant.

## Gate 6 — Independent test evidence

1. Free account A: scan, save, return, only free access; B cannot view A.
2. Paid package A: operator-only $150 synthetic receipt, verified adult consent, intake acceptance, six reviewed deliverables, family summary, a 20-minute review record; timestamps preserved.
3. Vanta A: owned account, real synthetic upload/capture, reliable result persistence and acknowledgement.
4. NIL Roster A: separately authenticated owned account, persisted opportunity A→B→A, signed receiver delivery, linked private Graph/Intelligence output.
5. Premium A: access to Intelligence, Vanta, NIL Roster after receipt/ack, through reload and new session. B, unauthorized coach, expired token and unrelated sibling denied.
6. Expiration/revoke/refund test: no premium access after the instant; free access continues. Idempotent repeated revocation.
7. Failure/rollback: partner offline, response replay, HMAC tamper, DB outage, failed payment, guardian revocation, duplicate callback, data unlink and resend.
8. Privacy: no server token or service-role key in HTML, JS bundles, logs or screenshots; no minor health data in recruiting fit ranking.

Each repository must pass its official full typecheck, lint, unit, integration and build gates, plus isolated Playwright journeys. Store sanitized proof: git SHA, CI URLs, test case IDs/counts, redacted preview host/db fingerprints, allowed/denied status codes, row counts before/after, job receipt IDs, manually reviewed session timestamps and unresolved blockers.

## Gate 7 — Shipping decision (human-controlled)

Do not merge or deploy unless Gate 0–6 evidence is collected, reviewed and written to PR #43 (and companion PRs). Distinguish code PASS from environment PASS from full browser/account PASS. Present explicit GO/NO-GO with reasons. Request founder approval separately for merging, schema migrations, live payment handling, production secrets, and launching actual athlete trials. Preserve rollback SHAs and a means to revoke only new entitlement rows.

Pricing contract: free Athlete Houze Basic and public GameSpeed; $150 Proof Sprint collected in person with included 20-minute review; $65 per additional consulting hour; proposed companion access lasts 60 days with no auto-renewal. Until Gate 3–5 passes, describe Vanta/NIL Roster trial benefit as **conditional/not yet provisioned**, not included live functionality.

## Cursor execution instruction

Work in the isolated branches; implement the **smallest secure working slices** in dependency order, and rerun official suites after each. Do not solve a blocked dependency by stubbing passing evidence, setting unsafe flags, using real production databases, disabling RLS, loosening guardian gates, or fabricating success responses. If a gate is blocked by unavailable credentials/preview database, stop only that gate and report the precise nonsecret input needed, then continue independent safe tasks. Produce an evidence table (PASS / FAIL / BLOCKED / NOT RUN), not a narrative of claimed success.

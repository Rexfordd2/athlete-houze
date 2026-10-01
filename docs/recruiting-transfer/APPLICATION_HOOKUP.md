# Local recruiting application hookup

This additive candidate keeps the existing authenticated FitMap PATCH route and
NIL pairing contract. It does not enable production recruiting transfer.

## Local configuration

Only an isolated Node development process may opt in:

- `AH_RECRUITING_TRANSFER_MODE=development`
- `DATABASE_URL=postgresql://<local-role>:<local-password>@127.0.0.1:<port>/athlete_houze_transfer_dev`
- `NIL_ROSTER_RECRUITING_TRANSFER_URL=http://127.0.0.1:<nil-port>/api/integrations/athlete-houze/recruiting-events`
- `APP_REPORT_HMAC_SECRET_NIL_ROSTER=<shared-development-HMAC-secret>`

The database must already contain the applicable Houze migration chain, including
0039, additive 0040 (bound acknowledgement), additive 0041 (pairing revocation
fence), and additive 0042 (durable outbound revocation operation). No schema is created by an application request. A remote host, different
database name, production/preview runtime, missing secret or non-loopback delivery
URL is refused. These values are development placeholders, not deployment settings.
The existing production migration guard remains unchanged.

## Athlete flow

1. In Athlete Graph → Sources, follow **Manage your NIL Roster connection** to the
   existing Intelligence connection card. The existing authenticated connect-intent
   route issues a short-lived code bound to the authorized athlete.
2. NIL Roster completes that existing pairing contract with its authenticated
   Supabase account UUID. No Clerk identifier or client-claimed Houze UUID is an
   account link. The NIL receiver counterpart must retain its pending pairing state
   and reconcile a lost response using the new development-only server-link-status
   endpoint.
3. Save an existing board decision through
   `PATCH /api/recruiting-board/:sessionId/fitmap`. In opted-in local mode, the
   application verifies the active consented pairing and canonical session-to-athlete
   binding, then saves the decision and outbox event in one database transaction.
   Anonymous claim-only access cannot export recruiting work.
4. After commit, delivery uses the preserved `shortlist_decision` event contract.
   `keep` maps to `interested`; `drop` to `pass`; `compare` and `needs_review` to
   `hold`. Explanations remain in Houze and never enter this transfer payload.
5. A validated acknowledgement is stored with the outbox delivery. Athlete Graph
   Sources revalidates that acknowledgement against the owned event and currently
   consented NIL account before displaying its recruiting summary. Older unbound
   deliveries, pending rows, disconnected accounts, and other athletes' rows are
   excluded. Recruiting decisions appear only to the athlete-self audience.

A failed delivery leaves the committed outbox row pending. The existing replay
helper is single-account development tooling: its expected NIL account must come
from a current trusted pairing. This is not a production background-delivery worker.
NIL edits are not automatically pushed into this ACK-based Graph projection; the
projection advances when a validated delivery returns a newer current revision.

## Pairing and revocation ordering

In local opted-in mode, complete-link uses one transaction for the existing
identity creation, code consumption, and report reattachment. Advisory locks are
ordered external account → connect code → Houze athlete, preventing competing
uses of one code and competing active NIL accounts for one athlete.

Local server-disconnect uses the same external-account lock and writes a durable
revocation fence even when an identity does not exist yet. A delayed completion
cannot redeem a code created at or before that fence. A lost completion response
is reconciled by the existing linked identity through authenticated
`POST /api/integrations/nil-roster/server-link-status`, rather than guessing a new
identity or silently reusing a consumed code.

Houze-initiated local disconnect calls NIL's HMAC-authenticated `server-revoke`
endpoint first. It persists an operation UUID before that request and reuses it on
retry. The response must bind the athlete, NIL account and operation UUID before
Houze reports local disconnection. A lost or mismatched response does not report
success. Successful new pairing clears the prior operation, so an old delayed
response cannot revoke the new Houze binding. The NIL receiver must retain its own
operation receipts and reject stale revocations after a new pairing. A conservative
same-second signature fence can require a later retry with the same operation ID.

Production pairing remains on its existing implementation. The development
hardening is not evidence that hosted pairing concurrency is repaired.

## Verification boundaries

Focused tests invoke the real Next route handlers with Request/Response objects,
but inject the authentication boundary and service/database dependencies where
noted. They prove that denied ownership and client-supplied identity fields do not
reach the transfer service; they do not prove live Clerk sign-in.

Graph tests use persisted-receipt-shaped inputs and verify reload, latest revision,
account isolation, unknown-field rejection and exclusion of legacy unbound rows.
Database integration evidence must be reported separately, naming the engine and
whether the actual application transaction ran. A PGlite result is not a native
Postgres multi-session result or a hosted Supabase/Neon migration result.

### Executed application evidence

The local integration run used PGlite through its PostgreSQL protocol socket,
the real `saveFitMapDecisionAndTransfer` function and the NIL Vite HTTP route.
It verified decision + outbox commit, bound ACK persistence, deliberate enqueue
failure rolling back the decision, and the actual Drizzle Graph loader showing
one owned summary and none for a coach audience. Actual pairing consumed a code
once, and a disconnect received before identity creation blocked its delayed code.

That run applied unchanged source migrations needed for these paths, not the
entire historical Houze schema chain. It does not establish native multi-session
advisory-lock scheduling, hosted migration journals, live Clerk/Supabase login, or
the full authenticated browser journey. The reciprocal HTTP revoke path has
strict ACK unit coverage; its lost-ACK/new-pairing ordering still needs the
cross-application integration run to be reported independently.

The runtime test initially exposed that a raw postgres transaction client cannot
be passed to the Drizzle constructor. This candidate uses the public Drizzle
transaction API and a parameter-preserving Queryable adapter instead. The actual
application transaction and rollback were rerun successfully after that repair.

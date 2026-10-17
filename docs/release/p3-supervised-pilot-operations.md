# Supervised athlete pilot — operational acceptance

Status: preparation only. No real athlete is onboarded. Billing stays off. Premium subscriptions, NIL Roster pairing, recruiting expansion, and live payments stay outside this sprint.

A supervised pilot may start only after the isolated preview in `p3-preview-isolation-and-founder-action.md` passes an independent health read, and after a founder records legal approval for the documents the preview serves. This file does not supply that approval.

## Onboarding

- Two synthetic families and one synthetic coach, created in the Clerk **test** instance.
- Each family has its own Clerk user. Athlete A and Athlete B do not share a session, browser profile, or athlete id.
- A minor athlete requires a guardian account and a recorded guardian consent before any report is linked.
- The operator confirms `APP_ENV=preview` and a non-production database host before creating the first user.
- Production Clerk live keys, the production Neon host, and the production Vanta Supabase project are excluded.

## Consent

- Privacy and terms versions, effective time, approver, content hashes, and `LEGAL_APPROVAL_BASIS=founder_operator` are set from a real founder approval.
- Consent is stored against the authenticated athlete. Withdrawal sets the external identity to disconnected. Later signed reports for that identity quarantine as unresolved. Already accepted rows stay as historical evidence and are not rewritten into an improvement.
- Self-report completion does not close a Houze development task.

## Coaching review capacity

- One authorized coach, with `app_metadata.role=coach` on the isolated Vanta project and a roster link only to the athlete they may review.
- The current movement clip is ungraded (`multiple_people`, no pose frames, null score). A pilot coach reviews that class of result as "needs review" and does not publish a performance gain.
- Capacity for the first pilot is one coach and the athletes that coach is explicitly rostered to. There is no queue, SLA, or after-hours coverage in this sprint.
- The coach opens an unrelated athlete and must receive the same existence-hiding denial as a stranger.

## Support

- Support during a later pilot is the founder or a named operator using the preview's own accounts.
- Error responses stay generic: `Unauthorized`, `Not found`, or `Service unavailable`. They do not include report rows, athlete ids, emails, or tokens.
- Missing Clerk configuration returns HTTP 503 with `Retry-After: 15` and no reports.

## Refunds

- `NEXT_PUBLIC_BILLING_ENABLED` stays `false` on the Vanta preview.
- No Checkout session, webhook, or price is required for this sprint.
- Because no charge is created, no refund is issued. A later paid pilot needs a separate refund policy and a founder decision before any price is enabled.

## Delivery obligations

What a later supervised pilot can promise, once the isolated journey has actually been executed:

- The athlete can sign in on the Clerk test instance.
- A persisted GameSpeed baseline and a signed Vanta movement result appear on that athlete's Houze record after refresh.
- One next action is shown, with its evidence source and time.
- A second family cannot read the first family's reports, notes, or private fields.
- The coach can review only the rostered athlete.

What this sprint does not promise:

- A graded or improved movement score. The accepted Vanta evidence is an insufficient clip.
- Live camera capture.
- Premium, NIL pairing, recruiting expansion, or payment.
- Production availability, a production deploy, or migration of the 11 legacy Vanta accounts.

## Evidence still required before a pilot starts

- Independent `GET /api/healthz` and `GET /api/launch/status` from the isolated previews.
- Two-family browser session recording on those previews.
- Coach allow and deny recording.
- HMAC replay rejection and consent withdrawal on the preview database.
- Source timestamps and connection labels read from persisted rows.

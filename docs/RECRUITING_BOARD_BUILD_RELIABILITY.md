# Recruiting board build reliability (preview)

## Problem

Owned football sessions could remain `failed` with zero Best 25 rows after an
upstream `createJob` error. UI “Try again” only navigated away and did not
restart the same owned session. Board GET is intentionally read-only (no engine
sync), so completion had no owned-path write channel after claim.

## Contract

Terminal server-authoritative states:

- `pending` — not started
- `running` — one authorized attempt active
- `completed` — durable ranked targets + summary
- `completed_empty` — engine succeeded with zero valid matches (not an error)
- `failed` — safe public error + retryable when safe

## Fix surface

- `POST /api/recruiting-board/[sessionId]/retry` — same-session retry
- `POST /api/recruiting-board/[sessionId]/build-status` — bounded engine sync
- Empty successful packages → `completed_empty`
- Board GET remains cold / read-only

## Rollback

Redeploy previous preview Worker version. No production, DNS, or DB migration
change is required for this fix.

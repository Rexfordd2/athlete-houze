# Operator readiness acceptance — 2026-11-13

Scope: read-only production acceptance of the Founding Athlete Proof Sprint operator board, plus the `OPERATOR_ACCESS_TOKEN` rotation. No case, payment, receipt, deliverable, message, or Worker secret was created or changed during verification. No customer export was downloaded. Athlete names, emails, and credential values are intentionally omitted.

## Verdict

**PASS.** The operator-readiness gate is closed. Athlete Houze is operationally verified for its existing offline (in-person) sales workflow.

Limitation: production has no paid case yet, so the paid-case price and balance line (`$X of $149`) was not observed live. It is covered by tests and the public offer, not by a production record.

## Production identity

| Item | Value |
| --- | --- |
| Worker | `athlete-houze` |
| Serving 100% | `04a44863-5529-4037-bc3b-011a69387dd4` |
| Release SHA (`/api/healthz`) | `fa62b98c1ca3661e2b5bace936cdbddc5b4ffee8` (`origin/main`) |
| Previously verified version | `737c3246-0884-45f5-8bbf-227224db223f` (`releaseSha:fa62b98…`, tag `git-fa62b98…`) |
| Staged, no traffic | `cdc029c9-dd33-41ae-b854-bcf0e6ba19f6`, `a5c9207c-1562-40b8-9b86-19f7f7d2fb71` |

## Deployment deviation

The token rotation was planned as a staged, no-traffic version (`wrangler versions secret put`) followed by a separately approved promotion. It did not happen that way.

- 2026-11-13 05:41:04 UTC: `OPERATOR_ACCESS_TOKEN` was saved in the Cloudflare dashboard by the founder's Cloudflare user (same user as the Wrangler login). The dashboard created version `04a44863` (`source: dash`) and deployed it to 100% one second later (deployment `98989e8f-94d9-4d4f-9224-1bebba0a9d57`). A dashboard secret save always deploys immediately.
- 05:43 and 05:48 UTC: `wrangler versions secret put` was run twice, creating `cdc029c9` and `a5c9207c`. Neither was deployed.
- The account audit log was not readable with the Wrangler OAuth scopes (HTTP 403).

Decision: keep `04a44863`. No rollback. Rolling back to `737c3246` would restore the retired credential.

## Code and configuration integrity

The uploaded module was downloaded through the Workers versions API and hashed (content not retained):

| Version | `worker.js` bytes | SHA-256 |
| --- | --- | --- |
| `4f4f7817` (earlier `fa62b98` upload) | 19,828,124 | `642ce8e2…c4f816` |
| `737c3246` | 19,827,574 | `43c348e5…59e3dd` |
| `04a44863` (live) | 19,827,574 | `43c348e5…59e3dd` |
| `a5c9207c` | 19,827,574 | `43c348e5…59e3dd` |

- The live version is byte-identical to the previously verified `737c3246`.
- The `fa62b98` build is not byte-reproducible (two uploads differ by 550 bytes), so the link to the Git SHA relies on `737c3246`'s release annotation, not a rebuild.
- Unchanged between `737c3246` and `04a44863`: the same 24 binding names and types, plain-text values (`SITE_URL`, empty `PROOF_SPRINT_CHECKOUT_URL`), compatibility date `2025-06-20`, `nodejs_compat`, handlers, Durable Object classes, and asset configuration.
- Secret values cannot be read back, so only `OPERATOR_ACCESS_TOKEN`'s value is expected to differ, and it was verified functionally (below).

## Production health

- `/api/healthz`: healthy, production mode, database configured and reachable, authenticated workflow ready, launch ready, 0 blockers.
- HTTP 200 without error pages: `/`, `/proof-sprint`, `/sign-in`, `/opportunity-scan`, `/privacy`, `/terms`. All 35 referenced `/_next/static` assets return 200.
- Public offer on `/proof-sprint`: "$149 one-time · in person"; additional consulting $65/hour; no card fields or checkout.
- Error-only `wrangler tail` during the checks: no Worker exceptions.

## Access control

| Request | Result |
| --- | --- |
| Signed out: `/dashboard/proof-sprint-cases`, `/unlock`, `/ledger`, `/dashboard` | 307 to `/sign-in?redirect=…` |
| Signed out: `/api/operator/proof-sprint-ledger` | 404 |
| Invalid `x-operator-token` on the ledger API | 404 |
| Signed in without the operator credential | Redirected to `/dashboard/proof-sprint-cases/unlock` |
| Signed in with the new credential (entered privately by the founder) | Board loads |

## Operator board (read-only)

- Case list loads: 5 existing cases, all "Complimentary team case · no payment" (4 in Intake, 1 Delivered).
- One case was opened by expanding its details panel only: stage track, saved records, FitMap state, 14-day plan, checklist, and parent summary render.
- Payment status displays correctly for complimentary cases; no price line is shown for them, by design.
- Revenue metrics: 0 paid athletes, 0 deposit-only, 5 complimentary, $0.00 collected, $0.00 refunded, $0.00 net, on-time delivery 100% (1 on time, 0 late, 0 overdue open). No legacy rows without receipts.
- In-app receipt ledger opens: 0 entries, 7 columns.

## Follow-ups

- The signed-in test account shows five athlete profiles with the same display name. Review separately; nothing was changed.
- The staged versions `cdc029c9` and `a5c9207c` carry no traffic. Leave them unused; do not deploy them without a new approval.
- Record future secret changes with `wrangler versions secret put` and a separately approved `wrangler versions deploy`, not the dashboard, to keep the staged-promotion trail.

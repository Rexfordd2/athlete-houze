# Production completion status

**Prompt:** 2 — authenticated production journeys (Studio, Graph, Passport, next actions)  
**Date:** 2026-09-10  
**Branch:** `cursor/clerk-e2e-accounts-bd58`  
**This document never contains credentials, emails, tokens, or Clerk subjects.**

## Verdict

| Gate | Status |
| --- | --- |
| Prompt 2 overall / core acceptance | **NOT PASS** |
| Production release identity | **PASS** |
| Beta freeze | **PASS** |
| Quality gates (typecheck, lint, unit tests, Cloudflare build) | **PASS** |
| Production deploy (`athlete-houze` only, secrets preserved) | **PASS** |
| Ticket sign-in + `/api/auth/check` | **PASS** |
| Athlete dashboard shell (`[data-active-athlete]`) | **FAIL** |
| Message Studio navigation / session | **NOT RUN** |
| Draft save (refresh, return, offline, conflict) | **NOT RUN** |
| Graph values / units / dates / evidence / sharing | **NOT RUN** |
| Two college-specific supported drafts | **NOT RUN** |
| Invented measurement / roster / offer / scholarship rejection | **NOT RUN** |
| Passport ownership, visibility, expiry, revocation | **NOT RUN** |
| Cross-athlete denial + required parent review | **NOT RUN** |
| Next actions across Home, Intelligence, Autopilot | **NOT RUN** |
| Manual edit during AI failure; copy ≠ send | **NOT RUN** |

Required journeys that are failed, blocked, or untested keep core acceptance at **NOT PASS**.

## Current environment (verified after Prompt 2 deploy)

| Surface | Host | `appMode` | `releaseSha` | `launchReady` |
| --- | --- | --- | --- | --- |
| Production | `athletehouze.com` | `production` | `4b0a1f082c97c5f8ecd288d95ea2b1581fac8bda` | `true` |
| Production www | `www.athletehouze.com` | (apex alias, 301 to apex) | same Worker | — |
| Beta (frozen) | `beta.athletehouze.com` | `preview` | `f68801d5e40da527fbd9ab1262db9d6078a30627` | `false` |
| Preview Worker | `athlete-houze-football-beta-preview.athlete-houze.workers.dev` | `preview` | `f68801d5e40da527fbd9ab1262db9d6078a30627` | `false` |

| Deploy field | Value |
| --- | --- |
| Command | `npm run deploy:sites` |
| Worker | `athlete-houze` only |
| Version ID | `f012aea5-7e9a-4087-b828-eb659fa2adba` |
| Bindings shown | `SITE_URL`, `PROOF_SPRINT_CHECKOUT_URL` |
| Runtime secrets | preserved (`keep_vars: true`; Clerk secret was not rotated) |
| Production database | unchanged (no migration) |
| Rollback SHA | `3c1137e93adc8d4f8d9ba809bcaeb6d206d2880f` |
| Beta / preview Worker | not deployed, not authenticated against, not written |

## Quality gates (this branch)

| Gate | Result |
| --- | --- |
| `npx tsc --noEmit` | pass |
| `npm run lint` | 0 errors (9 pre-existing warnings elsewhere) |
| `npm test` | 2134 passed, 1 skipped |
| `npm run build:sites` | pass, baked `releaseSha` `4b0a1f0…` |

## Authenticated production evidence (Prompt 2)

Target: `https://athletehouze.com`. Harness: Clerk testing token + `clerk.signIn({ emailAddress })` ticket path. Accounts A/B/C from Prompt 1. No passwords.

Command:

```
PLAYWRIGHT_BASE_URL=https://athletehouze.com AH_AUTHENTICATED_ACCEPTANCE=required AH_PRODUCTION_COMPLETION=required npx playwright test e2e/production-completion.spec.ts --project=chromium
```

What actually ran:

1. Clerk setup passed.
2. Ticket sign-in completed. `/api/auth/check` returned 200 `authenticated: true`. `/dashboard/auth-check` HTML stayed authenticated (did not bounce to Sign in).
3. The athlete Home/shell never exposed `[data-active-athlete]`.
4. Repeated terminal state on `https://athletehouze.com/dashboard`: **`/api/athlete-context` 401 `SIGNED_OUT/signed_out` while `/api/auth/check` is 200**.
5. Spec aborted before Message Studio, drafts, Graph, Passport, parent/coach, or next-action assertions. Parent and coach tickets were not minted on the latest run (lazy sign-in after the athlete board).

One earlier run reached Settings chrome as Preview Athlete Reed with Sign out visible and the full tool rail, still without an athlete badge (unresolved workspace projection). Later runs bounced between Sign in and `/dashboard` without the badge.

Youth parent-review of outreach was **not** exercised on the adult fixture. Unit coverage for pending parent-review blocking copy remains in `message-studio.test.ts`; that is not a substitute for the required production journey.

## Fixes deployed in this prompt (not sufficient for journey PASS)

- Message Studio author vs parent-reviewer gates, invented-claim copy block, parent-review endpoint, Passport share expiry, Graph evidence date/visibility attributes (live from `627364a`, still in `4b0a1f0`).
- Home `loadNextStep` bounds owned-board first-paint with `withDbTimeout` (8s).
- `/api/athlete-context` no longer uses `auth.protect()`; Clerk context without protect, handler still fail-closes (same pattern as Save Board claim). **Did not clear the SIGNED_OUT vs auth/check disagreement.**
- Playwright: ticket retry, already-signed-in recovery, athlete-context branching, production host gate. E2E-only commits after `4b0a1f0` were not required for this SHA.

## Blocker to clear before re-running journeys

`resolveActiveAthleteContext` / `getOrCreateAuthenticatedUser` reports `SIGNED_OUT` on `/api/athlete-context` for a request whose `/api/auth/check` canary (same `auth()` helper, same Playwright cookie jar) is authenticated. Dashboard layout therefore renders unresolved chrome (no `[data-active-athlete]`). Until those two routes agree on a live session, Prompt 2 journeys cannot start.

Do not treat unit tests or the ticket canary as journey PASS.

## Explicitly not done

- No beta deploy, beta authenticated test, beta data write, or preview config change
- No Prompt 2 journey marked PASS
- No live Stripe, no automated outreach
- No passwords requested or committed

---

# Prompt 1 record (historical)

**Prompt:** 1 — unblock existing synthetic Clerk accounts  
**Date:** 2026-09-10  
**Branch:** `cursor/clerk-e2e-accounts-bd58`  
**This document never contains credentials, emails, tokens, or Clerk subjects.**

## Verdict

| Gate | Status |
| --- | --- |
| Prompt 1 overall | **PASS** |
| Production release identity | **PASS** |
| Beta freeze | **PASS** |
| Synthetic User A sign-in + identity map | **PASS** |
| Synthetic User B sign-in + identity map | **PASS** |
| Synthetic User C sign-in + identity map | **PASS** |
| E2E harness ticket path on production | **PASS** |
| Passwords required | **No** |

Authenticated product journeys (Studio, Autopilot, Graph, Passport, invitations) were **not** run in this prompt.

## Current environment at Prompt 1 close (read-only)

| Surface | Host | `appMode` | `releaseSha` | `launchReady` |
| --- | --- | --- | --- | --- |
| Production | `athletehouze.com` | `production` | `c081b03d320777ed34c265ef73ea831c5f464269` | `true` |
| Production www | `www.athletehouze.com` | (apex alias) | same Worker | — |
| Beta (frozen) | `beta.athletehouze.com` | `preview` | `f68801d5e40da527fbd9ab1262db9d6078a30627` | `false` |
| Preview Worker | `athlete-houze-football-beta-preview.athlete-houze.workers.dev` | `preview` | `f68801d5e40da527fbd9ab1262db9d6078a30627` | `false` |

`origin/main` is `c081b03`. No newer authorized git work existed beyond that SHA. Beta was not deployed, not authenticated against, and not written to.

## Credential presence (Cursor process environment)

Checked privately. Values are not recorded here.

| Name | Present |
| --- | --- |
| `E2E_USER_A_EMAIL` | Yes |
| `E2E_USER_B_EMAIL` | Yes |
| `E2E_USER_C_EMAIL` | Yes |
| `E2E_USER_A_PASSWORD` | No |
| `E2E_USER_B_PASSWORD` | No |
| `E2E_USER_C_PASSWORD` | No |
| `CLERK_SECRET_KEY` | Yes (`sk_test_` development instance) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes (`pk_test_` development instance) |
| `e2e/.env.clerk.testing.local` | Absent (process env used instead) |

The three emails are distinct. Local testing-env files were not created and were not committed.

## E2E harness (what actually authenticates)

The retained Playwright harness does **not** read `E2E_USER_*_PASSWORD`.

Supported path, already wired:

1. `clerkSetup()` mints a Clerk testing token from `CLERK_SECRET_KEY`.
2. `setupClerkTestingToken()` injects that token into Frontend API calls.
3. `clerk.signIn({ page, emailAddress })` looks up the existing user, creates a short-lived **sign-in token (ticket)**, and completes `strategy: "ticket"`.
4. `/api/auth/check` must return `{ authenticated: true }`.

Sources: `e2e/helpers/fresh-authenticated-context.ts`, `e2e/helpers/authenticated-acceptance.ts`, `e2e/clerk.global.setup.ts`.

Required identities (display names already stored on the Clerk users):

| Account | Intended synthetic identity |
| --- | --- |
| A | Preview Athlete Reed |
| B | Preview Parent Cole |
| C | Preview Coach Hayes |

User C has `passwordEnabled=false` on Clerk, so a password secret **cannot** sign that account in. The ticket path is the only supported method that covers A, B, and C.

## Blocker found and cleared

Live `athletehouze.com` HTML already used the same Clerk development Frontend API as the Cursor environment (publishable-key frontend API fingerprint matched).

The production Worker secret did not. After ticket sign-in, `/api/auth/check` returned 401 with `x-clerk-auth-reason: jwk-kid-mismatch` (session JWT signed by instance A; Worker JWKS served instance B). Completing Clerk’s development handshake against that mismatch returned HTTP 500, which is why the previous release recorded “passwords absent” instead of a working sign-in.

**Fix applied (production Worker `athlete-houze` only):** `wrangler secret put CLERK_SECRET_KEY` using the already-authorized Cursor secret that matches the baked publishable key. No code deploy. `/api/healthz.releaseSha` remained `c081b03…`. Preview Worker / `beta.athletehouze.com` were not changed.

## Per-account proof (production, ticket path)

Target: `https://athletehouze.com`. Method: harness ticket sign-in (`clerk.signIn({ emailAddress })`). No Setup submit, no athlete writes, no invitations, no beta host.

| Account | Clerk lookup | Ticket sign-in | `/api/auth/check` | Maps to intended name | Result |
| --- | --- | --- | --- | --- | --- |
| A | found, not banned/locked, email verified | `complete` | 200 `authenticated: true` | Preview Athlete Reed | **PASS** |
| B | found, not banned/locked, email verified | `complete` | 200 `authenticated: true` | Preview Parent Cole | **PASS** |
| C | found, not banned/locked, email verified, password disabled | `complete` | 200 `authenticated: true` | Preview Coach Hayes | **PASS** |

Client-trust / OTP UI did not appear. Distinct Clerk user IDs. Sessions were signed out after the check.

## If passwords were still necessary (they are not)

Do **not** paste passwords into chat, tickets, or git.

Exact Cursor setup, only if a later prompt abandons the ticket path:

1. Open this Cloud Agent environment: [09a38b79-aa4d-11f1-b532-320a589b8025](https://cursor.com/dashboard/cloud-agents/environments/e/09a38b79-aa4d-11f1-b532-320a589b8025).
2. Use the **Secrets** tab (not `.cursor/environment.json`, not a Build Secret).
3. Add three **Runtime Secrets** (redacted in transcripts; still injected as process env), names exactly:
   - `E2E_USER_A_PASSWORD`
   - `E2E_USER_B_PASSWORD`
   - `E2E_USER_C_PASSWORD`
4. Scope them to this environment / `athlete-houze` repository group. User/team secrets also work if they inject into the process; Build Secrets do not.
5. Start a **new** agent (or Update environment) after saving. A VM that booted before the secret will not see it.
6. Confirm with presence-only checks (`printenv E2E_USER_A_PASSWORD` must be non-empty; never print the value).
7. The current harness still would not use those names until code is added. User C cannot authenticate by password today.

See `docs/LOCAL_PREVIEW_SETTINGS.md` and [Cursor secret types](https://cursor.com/docs/cloud-agent/security-network).

## Remaining dependency

**None for Prompt 1.** Later authenticated GPT/E2E journeys can use the existing ticket harness against `https://athletehouze.com` with `PLAYWRIGHT_BASE_URL` set to that host. Pointing Playwright at the preview Worker / beta host remains forbidden while beta is frozen.

## Explicitly not done

- No beta deploy, beta authenticated test, beta data write, or preview config change
- No real-user account changes
- No authentication disabled
- No passwords requested or committed
- No live Stripe, no automated outreach

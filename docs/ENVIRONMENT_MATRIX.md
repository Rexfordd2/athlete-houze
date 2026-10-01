# Environment matrix — source-of-truth reference

**Prepared:** 2026-08-06
**Authority:** the source code, not `wrangler secret list`.

`wrangler secret list` shows only Worker *secrets*. It does not show `vars` in
`wrangler.jsonc`, and it cannot show values inlined at **build time**. Any
`NEXT_PUBLIC_*` variable is baked into the bundle when `build:sites` runs, so setting it
as a Worker secret afterwards does **not** reach client code. Treat the two categories
separately.

No values appear in this file. Verify presence only.

---

## 1. How to verify presence without printing values

```powershell
# Worker runtime secrets - names only
npx wrangler secret list --name athlete-houze

# Non-secret Worker vars
#   read the "vars" block of wrangler.jsonc

# Local files - names and set/empty only, never values
Get-Content .env.local |
  Where-Object { $_ -match '^[A-Za-z_][A-Za-z0-9_]*=' } |
  ForEach-Object {
    $n,$v = ($_ -split '=',2)
    "{0,-45} {1}" -f $n, $(if ($v.Trim()) { 'SET' } else { 'EMPTY' })
  }

# Build-time inlining check - does the built client bundle contain a Clerk key prefix?
Select-String -Path .open-next/assets/_next/static/**/*.js -Pattern 'pk_(test|live)_' -List
```

---

## 2. Legend

- **Phase** — `build` means consumed while `build:sites` runs and inlined into output;
  `runtime` means read per request.
- **Secret** — must never appear in client bundles, logs, or git.

---

## 3. Athlete Houze — authentication

| Key | Phase | Secret | Required | Behavior when absent |
|-----|-------|--------|----------|----------------------|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | **build** | No | Yes for any authenticated surface | `middleware.ts` skips Clerk entirely and protected routes are not gated; `AppClerkProvider` renders children without a provider; `auth()` throws and now fails closed to unauthenticated, so pages redirect to `/sign-in` and APIs return 401 |
| `CLERK_SECRET_KEY` | runtime | **Yes** | Yes for any authenticated surface | Read by the Clerk SDK internally, never by app code. Without it Clerk cannot verify sessions; sign-in cannot complete |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | **build** | No | Optional | Clerk default routing |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | **build** | No | Optional | Clerk default routing |
| `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL` | **build** | No | Optional | Clerk default post-sign-in redirect |
| `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` | **build** | No | Optional | Clerk default post-sign-up redirect |

> **Critical ordering note.** `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` is build-time. It must
> be present in the environment **when `npm run build:sites` runs**, then the resulting
> package deployed. Adding it as a Worker secret to an already-built package will not
> enable client-side Clerk.

**Rotation:** rotate in the Clerk dashboard, update the build environment and the
`CLERK_SECRET_KEY` Worker secret, rebuild, redeploy. Publishable keys are public by
design; the secret key is not.

---

## 4. Athlete Houze — database

| Key | Phase | Secret | Required | Behavior when absent |
|-----|-------|--------|----------|----------------------|
| `DATABASE_URL` | runtime | **Yes** | Yes | `createDb()` throws `DATABASE_URL is not set` on first property access. The client is a lazy Proxy, so builds succeed and failures occur per request |
| `PRODUCTION_DATABASE_HOST_FINGERPRINT` | runtime (tooling) | No | Preview tooling only | Preview safety check degrades to `PREVIEW_DATABASE_ASSERTION` only |
| `PREVIEW_DATABASE_ASSERTION` | runtime (tooling) | No | Preview only | Preview deploy refuses to proceed |
| `USE_NEON_SERVERLESS` | runtime | No | Optional | Auto-detected: Neon HTTP driver on Workers, postgres.js locally |

`channel_binding` is stripped automatically for the Workers HTTP driver.

**Rotation:** rotate in Neon, update the Worker secret and local `.env.local`. See
`docs/SECRET_ROTATION_NOTICE.md`.

---

## 5. Athlete Houze — app-report ingestion (`POST /api/app-reports`)

**The two auth modes are either/or, not both.** `getAppReportHmacSecret()` falls back to
`APP_REPORT_TOKEN` when `APP_REPORT_HMAC_SECRET` is unset, so a single
`APP_REPORT_TOKEN` enables **both** bearer and HMAC. Set `APP_REPORT_HMAC_SECRET` only to
use a distinct signing secret.

| Key | Phase | Secret | Required | Behavior when absent |
|-----|-------|--------|----------|----------------------|
| `APP_REPORT_TOKEN` | runtime | **Yes** | Yes — minimum viable ingest config | Every request rejected `401 AUTH_NOT_CONFIGURED`. Acts as the documented kill switch |
| `APP_REPORT_HMAC_SECRET` | runtime | **Yes** | Optional | Falls back to `APP_REPORT_TOKEN` for signature verification |
| `APP_REPORT_ALLOWED_ORIGINS` | runtime | No | Optional | **All origins accepted.** Requests with no `Origin` (normal server-to-server) are always allowed; the allowlist only constrains browser callers |
| `APP_REPORT_RATE_LIMIT` | runtime | No | Optional | Defaults to `60` requests |
| `APP_REPORT_RATE_WINDOW_MS` | runtime | No | Optional | Defaults to `60000` ms |

**Recommended production choice:** HMAC via `APP_REPORT_TOKEN` only, with
`APP_REPORT_ALLOWED_ORIGINS` left unset (senders are server-to-server and send no
`Origin`). Replay window is fixed at 300 seconds in `auth.ts`.

**Rotation:** senders accept both bearer and HMAC, so rotate by issuing the new secret to
senders first, then updating the Worker secret. Documented in
`docs/intelligence-spine/OPERATOR_RUNBOOK.md`.

---

## 6. Athlete Houze — AI

| Key | Phase | Secret | Required | Behavior when absent |
|-----|-------|--------|----------|----------------------|
| `AI_PROVIDER` | runtime | No | Optional | Provider selection; `workers_ai` also drops the OpenAI SDK from the bundle |
| `OPENAI_API_KEY` | runtime | **Yes** | Only when `AI_PROVIDER` uses OpenAI | Deterministic fallback path is used |
| `OPENAI_MODEL`, `OPENAI_TIMEOUT_MS`, `OPENAI_MAX_RETRIES` | runtime | No | Optional | Built-in defaults |
| `STRICT_AI_PROVIDER` | runtime | No | Optional | Non-strict provider selection |
| `WORKERS_AI_*` | runtime | No | Optional | Workers AI model/binding defaults |
| ~~`AI_INTERPRETER_URL`~~ | — | — | **Not implemented** | **No source file reads this key.** It appears in `.env.example` and three docs, but `interpret.ts` takes an optional interpreter as a function argument, not from the environment. Setting it has no effect |

Stakeholder briefs always have a deterministic fallback, and AI output is schema-validated
locally regardless of provider.

---

## 7. Athlete Houze — recruiting board and engine

| Key | Phase | Secret | Required | Behavior when absent |
|-----|-------|--------|----------|----------------------|
| `RECRUITING_BOARD_SESSION_STORE` | runtime | No | Yes in production | Must be `db`. `json` is **hard-rejected** when `NODE_ENV=production`; `db` additionally requires `DATABASE_URL` |
| `RECRUITING_ENGINE_MODE` | runtime | No | Yes on Workers | Must be `external` on Cloudflare; `local`/`dev_seed` are blocked there |
| `RECRUITING_ENGINE_SERVICE_URL` | runtime | No | Yes in external mode | Builds cannot run |
| `RECRUITING_ENGINE_SERVICE_TOKEN` | runtime | **Yes** | Yes in external mode | Engine rejects calls |
| `ENABLE_RECRUITING_BOARD_BUILDS` | runtime | No | Optional | Allowed by default when DB + engine config present; acts as a kill switch |
| `ENABLE_RECRUITING_BOARD_DEV_SEED`, `ENABLE_PARSE_EXISTING`, `ENABLE_RECRUITING_BOARD_INTERNAL_DIAGNOSTICS` | runtime | No | Optional | Off — correct for production |

---

## 8. Athlete Houze — site, legal, and operator

| Key | Phase | Secret | Required | Behavior when absent |
|-----|-------|--------|----------|----------------------|
| `NEXT_PUBLIC_SITE_URL` | **build** | No | Recommended | Falls back to `https://athletehouze.com` for metadata/canonicals |
| `SITE_URL` / `PREVIEW_SITE_URL` | runtime (tooling) | No | QA scripts only | QA scripts require an explicit target |
| `APP_ENV` | runtime | No | Recommended | Distinguishes `preview` from production behavior |
| `LEGAL_PRIVACY_VERSION`, `LEGAL_TERMS_VERSION`, `LEGAL_APPROVED_AT`, `LEGAL_APPROVED_BY` | runtime | No | Yes for private athlete save in production | Private profile/board save stays gated; marketing and anonymous football preview remain available |
| `ENABLE_OPERATOR_UI`, `OPERATOR_ACCESS_TOKEN` | runtime | token is **secret** | Optional | Operator surfaces stay off — correct for production |
| `ENABLE_DEMO_MUTATIONS`, `ENABLE_DEMO_RESET`, `NEXT_PUBLIC_DEMO_MODE` | mixed | No | Optional | Demo writes disabled — correct for production |
| `ENABLE_DEV_HEALTH` | runtime | No | Optional | Diagnostics off |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `INVESTOR_NOTIFICATION_EMAIL` | runtime | key is **secret** | Optional | Lead notification emails are not sent |

---

## 9. Vanta sender (external repository — not in this workspace)

Per `docs/intelligence-spine/VANTA_SENDER_GUIDE.md`:

| Key | Phase | Secret | Required | Behavior when absent |
|-----|-------|--------|----------|----------------------|
| `ATHLETE_HOUZE_REPORT_URL` | runtime | No | Yes | Sender cannot deliver |
| `ATHLETE_HOUZE_REPORT_SECRET` | runtime | **Yes** | Yes | Athlete Houze returns 401 |
| `ATHLETE_HOUZE_SOURCE_APP` | runtime | No | Yes | Must be `vanta` to pass contract validation |
| `ATHLETE_HOUZE_SOURCE_ENVIRONMENT` | runtime | No | Yes | Must be one of `local`, `test`, `staging`, `preview`, `production` |

## 10. NIL Roster sender (external repository — not in this workspace)

Same key shape per `docs/intelligence-spine/NIL_ROSTER_SENDER_GUIDE.md`, with
`ATHLETE_HOUZE_SOURCE_APP` set to `nil_roster`.

---

## 11. Presence status by deployment

Verified 2026-08-06. Names only.

| Key | Local `.env.local` | Preview `.env.preview.local` | Production Worker |
|-----|--------------------|------------------------------|-------------------|
| `DATABASE_URL` | Present | Present | Present |
| `DEMO_ATHLETE_ID` | Present | Present | Present |
| `AI_PROVIDER` | Present | — | Present |
| `RECRUITING_BOARD_SESSION_STORE` | Present | Present | Present |
| `RECRUITING_ENGINE_MODE` | Present | Present | Present |
| `RECRUITING_ENGINE_SERVICE_URL` | Present | Present | Present |
| `RECRUITING_ENGINE_SERVICE_TOKEN` | Present | Present | Present |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | **Absent** | Present | **Absent** |
| `CLERK_SECRET_KEY` | **Absent** | Runtime-only | **Absent** |
| `APP_REPORT_TOKEN` | **Absent** | **Absent** | **Absent** |
| `APP_REPORT_HMAC_SECRET` | **Absent** | **Absent** | **Absent** |
| `APP_REPORT_ALLOWED_ORIGINS` | **Absent** | **Absent** | **Absent** (all origins accepted) |
| `LEGAL_*` | **Absent** | Present | **Absent** |
| `APP_ENV` | **Absent** | Present | **Absent** |

**Minimum additions to make production functional:** `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
(at build time), `CLERK_SECRET_KEY` (Worker secret), `APP_REPORT_TOKEN` (Worker secret),
and the `LEGAL_*` set if private athlete save is to be enabled.

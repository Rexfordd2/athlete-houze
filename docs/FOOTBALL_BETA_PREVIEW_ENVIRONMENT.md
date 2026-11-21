# Football Beta — Isolated Preview Environment

**Purpose:** Remote Cloudflare preview Worker for football-beta release-candidate smoke — **not** production.  
**Pattern:** Separate Wrangler config (`wrangler.preview.jsonc`) — pattern **B**.  
**Do not deploy from this document alone.** Pair with `docs/FOOTBALL_BETA_RELEASE_CHECKLIST.md` and operator secrets.  
**This document never contains secret values.**

---

## Isolation summary

| Item | Value |
|------|--------|
| Production Worker | `athlete-houze` (`wrangler.jsonc`) |
| Preview Worker | `athlete-houze-football-beta-preview` (`wrangler.preview.jsonc`) |
| workers.dev | Enabled on preview (`workers_dev: true`) |
| Custom domains | **`beta.athletehouze.com` only** on preview (never `athletehouze.com` / `www`) |
| Production routes | **None** on preview (apex/www remain on production Worker) |
| Database | **Isolated preview Postgres only** — never production athlete data |
| `APP_ENV` | `preview` (safe defaults; mutations off) |

**Branded beta URL:**

```text
https://beta.athletehouze.com
https://beta.athletehouze.com/football
```

**Operator fallback (workers.dev still enabled):**

```text
https://athlete-houze-football-beta-preview.athlete-houze.workers.dev
```

Confirm the exact URL from deploy output, then set `SITE_URL` / `NEXT_PUBLIC_SITE_URL` to `https://beta.athletehouze.com` (not the production apex).

---

## Commands

| Action | Command |
|--------|---------|
| Build preview bundle | `npm run build:sites:preview` |
| Predeploy guards | `npm run predeploy:preview` |
| Deploy preview Worker | `npm run deploy:sites:preview` |
| Smoke preview | `SITE_URL=<preview-url> npm run smoke:preview` |
| Production build (unchanged) | `npm run build:sites` |
| Production deploy (unchanged) | `npm run deploy:sites` |

`npm run deploy:sites` still targets **production** `wrangler.jsonc` only. It does **not** silently switch to preview.

### Preview removal / rollback

```powershell
npx wrangler delete --config wrangler.preview.jsonc --name athlete-houze-football-beta-preview
```

Or disable the Worker in Cloudflare dashboard. This does **not** affect `athlete-houze` production.

---

## SITE_URL sequence

1. Ensure isolated preview DB + secrets are prepared (below).
2. `npm run build:sites:preview`
3. `npm run predeploy:preview` (must pass static + infra checks)
4. `npm run deploy:sites:preview`
5. Copy the workers.dev URL from deploy output
6. Set `SITE_URL` (and optionally `PREVIEW_SITE_URL` / `NEXT_PUBLIC_SITE_URL`) to that URL
7. `npm run smoke:preview`
8. Optional full matrix: `docs/FOOTBALL_BETA_SMOKE_TEST.md` against preview `SITE_URL`

Do **not** set preview `SITE_URL` to `https://athletehouze.com` or `https://www.athletehouze.com`. Use `https://beta.athletehouze.com` (or the workers.dev fallback).

---

## Isolated database requirement

- Preview **must** use a separate non-production Postgres database.
- Apply the **latest repo migrations** (`0017_privacy_consent_and_dsar` journal head) to that preview DB **before** relying on progressive graph / consent / DSAR surfaces.
- Migrations are **not** applied by deploy scripts. Apply only with explicit operator approval against the preview URL.
- **Never** point preview `DATABASE_URL` at production athlete data.
- Operator must set `PREVIEW_DATABASE_ASSERTION=confirmed_non_production` after verifying the URL host/DB name.
- Optional: set `PRODUCTION_DATABASE_HOST_FINGERPRINT` to the production DB hostname (no credentials). Predeploy fails closed if `DATABASE_URL` host matches.

---

## Legal-gate / auth / session / engine

| Concern | Preview expectation |
|---------|---------------------|
| Legal gates | Same code path as production; unset/placeholder `LEGAL_*` keeps private saves blocked; marketing/anonymous football remain available |
| Authentication | Clerk AuthN foundation on preview (`@clerk/nextjs`); canary routes only — **not** athlete ownership; demo dashboards unchanged; do not load real minors |
| Preview env loader | `scripts/run-with-preview-env.ts` loads `.env.preview.local` for preview build/predeploy/deploy/smoke only |
| Session storage | `RECRUITING_BOARD_SESSION_STORE=db` + preview `DATABASE_URL` (Workers reject json filesystem store) |
| Engine adapter | `RECRUITING_ENGINE_MODE=external` + preview engine URL/token secrets |
| Kill switches | Safe beta defaults in `wrangler.preview.jsonc` vars (mutations/operator/parse/dev-seed off) |

---

## Required non-secret variables

| Name | Required | Notes |
|------|----------|-------|
| `APP_ENV` | Yes | Must be `preview` |
| `PREVIEW_DATABASE_ASSERTION` | Yes | Exactly `confirmed_non_production` |
| `RECRUITING_BOARD_SESSION_STORE` | Yes | `db` |
| `RECRUITING_ENGINE_MODE` | Yes | `external` (also in Wrangler vars) |
| `PRODUCTION_DATABASE_HOST_FINGERPRINT` | Recommended | Hostname only; blocks prod-classified DB |
| `SITE_URL` | After first deploy | Preview workers.dev URL for smoke |
| `PREVIEW_SITE_URL` / `NEXT_PUBLIC_SITE_URL` | Build-time override | Must not be production apex |
| Kill-switch flags | Yes (defaults in Wrangler vars) | Stay `false` for beta |

## Required secrets (names only)

| Name | Required |
|------|----------|
| `DATABASE_URL` | Yes — preview DB only |
| `DEMO_ATHLETE_ID` | Yes — preview seed athlete |
| `RECRUITING_ENGINE_SERVICE_URL` | Yes |
| `RECRUITING_ENGINE_SERVICE_TOKEN` | Yes |
| `LEGAL_*` | Optional for marketing smoke; required for private-save QA |
| `CLERK_SECRET_KEY` | Yes for Clerk runtime — preview Worker secret only; **not** required at build |
| `OPERATOR_ACCESS_TOKEN` | Optional; operator UI remains off by default |
| `RESEND_*` | Optional |

### Clerk public vars (preview build — presence in `.env.preview.local`)

| Name | Required | Notes |
|------|----------|-------|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes | Preview/development Clerk instance |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | Yes | Typically `/sign-in` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | Yes | Typically `/sign-up` |
| `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL` | Yes | Participant setup: `/dashboard/setup` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` | Yes | Participant setup: `/dashboard/setup` |

Do not use deprecated `NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL` / `AFTER_SIGN_UP_URL`. Verify with `npm run preview:env:verify`.

Set Worker secrets with:

```powershell
npx wrangler secret put DATABASE_URL --config wrangler.preview.jsonc
```

---

## Variable matrix

| Variable | Required | Secret? | Build / runtime | Preview purpose | Safe classification | May equal production? |
|----------|----------|---------|-----------------|-----------------|---------------------|------------------------|
| `APP_ENV` | Yes | No | Runtime (Wrangler vars) | Preview marker | `preview` | **No** |
| `PREVIEW_DATABASE_ASSERTION` | Yes | No | Predeploy shell | Operator non-prod DB attestation | `confirmed_non_production` | N/A |
| `PRODUCTION_DATABASE_HOST_FINGERPRINT` | Recommended | No | Predeploy shell | Prod host fingerprint | hostname only | N/A (describes prod) |
| `DATABASE_URL` | Yes | **Yes** | Runtime secret | Preview Postgres | isolated preview DB | **No** |
| `DEMO_ATHLETE_ID` | Yes | Sensitive | Runtime secret | Preview demo athlete | preview seed UUID | Prefer **no** |
| `RECRUITING_BOARD_SESSION_STORE` | Yes | No | Runtime | Durable sessions | `db` | Value may match; **DB must not** |
| `RECRUITING_ENGINE_MODE` | Yes | No | Runtime | External engine | `external` | Value may match |
| `RECRUITING_ENGINE_SERVICE_URL` | Yes | Sensitive | Runtime secret | Engine endpoint | preview/non-prod engine preferred | Prefer **no** |
| `RECRUITING_ENGINE_SERVICE_TOKEN` | Yes | **Yes** | Runtime secret | Engine auth | preview token | **No** |
| `SITE_URL` | After deploy | No | Runtime / smoke | Public preview origin | workers.dev preview host | **No** |
| `NEXT_PUBLIC_SITE_URL` | Build | No | Build-time | Canonical/OG | preview workers.dev | **No** |
| `NEXT_PUBLIC_DEMO_MODE` | Yes (authenticated preview) | No | Build-time | Demo UI hint | `false` for signed-in athlete resolution | Must be **false** for this preview |
| `NEXT_PUBLIC_ENABLE_COACH_REVIEW` | Yes | No | Build-time | Coach UI gate | `false` | Prefer **no** (keep false) |
| `ENABLE_DEMO_MUTATIONS` | Yes | No | Runtime | Kill switch | `false` | Value should stay false |
| `ENABLE_DEMO_RESET` | Yes | No | Runtime | Kill switch | `false` | Value should stay false |
| `ENABLE_OPERATOR_UI` | Yes | No | Runtime | Kill switch | `false` | Prefer false |
| `ENABLE_PARSE_EXISTING` | Yes | No | Runtime | Kill switch | `false` | Prefer false |
| `ENABLE_RECRUITING_BOARD_DEV_SEED` | Yes | No | Runtime | Kill switch | `false` | Prefer false |
| `ENABLE_DEV_HEALTH` | Yes | No | Runtime | Kill switch | `false` | Prefer false |
| `ENABLE_COACH_REVIEW` | Yes | No | Runtime | Kill switch | `false` | Prefer false |
| `LEGAL_PRIVACY_VERSION` | For private-save QA | No | Runtime | Legal gate | counsel version | May match string |
| `LEGAL_TERMS_VERSION` | For private-save QA | No | Runtime | Legal gate | counsel version | May match string |
| `LEGAL_APPROVED_AT` | For private-save QA | No | Runtime | Legal gate | ISO timestamp | May match |
| `LEGAL_APPROVED_BY` | For private-save QA | No | Runtime | Legal gate | operator id | May match |

---

## Accidental production overwrite prevention

1. Separate config file — `deploy:sites:preview` never opens `wrangler.jsonc`.
2. Preview Worker name ≠ `athlete-houze`.
3. Preview config may attach **only** `beta.athletehouze.com` — never apex/`www`.
4. `predeploy:preview` fails if preview config names production Worker, contains apex/www, `APP_ENV=production`, missing/prod-classified DB, dirty git tree, or local HEAD ≠ pushed branch tip.
5. `tools/` must not appear in Wrangler assets / `.open-next` packaging inputs (local `tools/` remains `.git/info/exclude` only).
6. `next.config.ts` sets `outputFileTracingExcludes` for `./tools/**/*`; `build:sites:preview` additionally scrubs any residual traced `tools/` from `.open-next` and fails closed if residual remains.

---

## Explicit warnings

- Preview must **never** use production athlete data.
- Do **not** run `npm run deploy:sites` when intending preview.
- Do **not** upload `tools/` or contact-lake outputs to Cloudflare.
- Do **not** treat preview workers.dev as a public youth product surface.

---

## Status check — 2026-11-21

- `https://beta.athletehouze.com/api/healthz` answers healthy with `releaseSha` `13e4a6569e53cae67586374dacc467384ed4d905` (2026-10-04), well behind `main`.
- A browser opening `https://beta.athletehouze.com/` is redirected through a Clerk development-instance handshake (`?__clerk_handshake=…`) and lands on **HTTP 500 Internal Server Error**. A plain `curl` without the handshake gets 200, so health checks alone do not show the failure.
- No public Athlete Houze page links to the beta hostname. Companion apps link to `https://athletehouze.com/` only.
- No code or Cloudflare change was made. Fixing the hostname needs an owner decision with Cloudflare authorization, either:
  1. retire the preview (see **Preview removal / rollback**) so the custom domain stops serving a broken page, or
  2. redeploy the preview from a current, accepted commit with working preview Clerk keys.

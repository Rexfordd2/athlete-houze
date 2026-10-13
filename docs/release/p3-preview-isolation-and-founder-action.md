# P3 preview isolation — founder action required

Status: hosted authenticated acceptance is stopped. No production merge, deployment, account promotion, billing activation, or real athlete onboarding is authorized.

Observed 2026-10-13T17:16:00Z from this environment, without signing in and without sending cookies:

| Host | Request | Result |
| --- | --- | --- |
| `athlete-houze-git-cursor-p2-vanta-houze-in-1c082c-athleteledger.vercel.app` | `GET /api/healthz` | HTTP 302 to `vercel.com/sso-api`. Body: Vercel Authentication. |
| `vanta-git-cursor-p2-vanta-movement-proof-b303-athleteledger.vercel.app` | `GET /api/launch/status` | HTTP 302 to `vercel.com/sso-api`. Body: Vercel Authentication. |

Vercel project inspectors already associated with those deployments:

- Athlete Houze: team `athleteledger`, project `athlete-houze`, project id `prj_LaLBookIyWM346GsKzDqYb670bfT`, inspector `F5uerwuZ5PsnH2EZnAYUWAvmvqMy`.
- Vanta: team `athleteledger`, project `vanta`, inspector `6dJLcb2LQ9JDKaKJks53Qv9enq1b`.

This environment has no Vercel MCP connection and the GitHub deployments API is not readable by the integration. The health JSON could not be re-read here. The last operator observation still stands and is treated as the fail-closed state:

- Vanta preview reports Supabase project `puwjpnmlfwaxtrjtxxsj`.
- Athlete Houze preview reports `appMode=production`, `dbConfigured=false`, `authenticatedWorkflowReady=false`, `launchReady=false`.
- No branch-scoped Vercel environment entries were returned for `cursor/p2-vanta-houze-ingest-b303` or `cursor/p2-vanta-movement-proof-b303`.

`APP_ENV` is not inferred from `VERCEL_ENV`. On Vercel, `NODE_ENV=production` with `APP_ENV` unset resolves to `appMode=production` (`src/lib/deployment/deployment-env.ts`). That matches the Houze observation.

## Required Athlete Houze Preview configuration

Set these on the existing Vercel project `athleteledger/athlete-houze`, scoped to Preview, and additionally scoped to branch `cursor/p2-vanta-houze-ingest-b303` (or the later acceptance branch) before any redeploy. Values stay in the Vercel dashboard. This document does not contain them.

| Name | Required value class |
| --- | --- |
| `APP_ENV` | `preview` |
| `PREVIEW_DATABASE_ASSERTION` | `confirmed_non_production` |
| `PRODUCTION_DATABASE_HOST_FINGERPRINT` | `ep-rough-shadow-adoal8x9-pooler.c-2.us-east-1.aws.neon.tech` |
| `DATABASE_URL` | Neon (or Postgres) URL whose host is not that fingerprint and is not a production branch |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk **test** instance, prefix `pk_test_` |
| `CLERK_SECRET_KEY` | Matching Clerk **test** instance, prefix `sk_test_` |
| `SITE_URL` | Exact preview origin for that deployment, scheme plus host |
| `AUTHENTICATED_WORKFLOW_READY` | Leave unset until the isolation checks below pass. Then the founder may set `true` for the preview only. |
| `LEGAL_PRIVACY_VERSION` | Founder-supplied version of the privacy text actually served |
| `LEGAL_TERMS_VERSION` | Founder-supplied version of the terms text actually served |
| `LEGAL_APPROVED_AT` | ISO timestamp of a real founder approval |
| `LEGAL_APPROVED_BY` | Founder identity that recorded the approval |
| `LEGAL_DOCUMENTS_EFFECTIVE_AT` | ISO timestamp, not in the future |
| `LEGAL_PRIVACY_CONTENT_HASH` | SHA-256 of the approved privacy body |
| `LEGAL_TERMS_CONTENT_HASH` | SHA-256 of the approved terms body |
| `LEGAL_APPROVAL_BASIS` | `founder_operator` |
| `APP_REPORT_HMAC_SECRET` | New preview-only secret. Generate a fresh value. Do not copy the production secret. |

`NODE_ENV` on Vercel remains `production` for Preview builds. `privateOnboardingAllowed` is then true only when the legal configuration is actually ready (`src/lib/privacy/policy-configuration.ts`). This sprint does not invent approval names, dates, or hashes.

After a founder-approved redeploy, `GET /api/healthz` must show, before any sign-in:

- `appMode` is `preview`
- `dbConfigured` is true and `dbReachable` is true
- `releaseSha` equals the deployed candidate
- `legalConfiguration.ready` is true
- `authenticatedWorkflowReady` is true only after the founder sets that flag on the isolated preview
- `launchReady` is true only when `src/lib/deployment/launch-readiness.ts` has an empty blocker list
- the database host used by the deployment is excluded by `PRODUCTION_DATABASE_HOST_FINGERPRINT`

Candidate SHA for the current Houze ingest branch: `deeadeea34cd6516a573b5f33a831263a07204fd`.

## Required Vanta Preview configuration

Set these on the existing Vercel project `athleteledger/vanta`, Preview scope, branch `cursor/p2-vanta-movement-proof-b303` or the later acceptance branch.

| Name | Required value class |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<new-ref>.supabase.co` for a new disposable project. Host must not be `puwjpnmlfwaxtrjtxxsj.supabase.co` and must not be GameSpeed `juyggnkcwfwdbhguzdgn.supabase.co`. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon key of that same new project |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role of that same new project, server-only |
| `NEXT_PUBLIC_APP_URL` | Exact Vanta preview origin |
| `NEXT_PUBLIC_DEMO_MODE` | `false` |
| `NEXT_PUBLIC_BILLING_ENABLED` | `false` |
| `NEXT_PUBLIC_ENABLE_LIVE_CAMERA` | `false` until a separate camera validation |
| `ATHLETE_HOUZE_REPORTING_MODE` | `off` until the founder approves a preview-only sender. `canary` sends signed reports and must not point at production Houze. |
| `ATHLETE_HOUZE_REPORT_URL` | Preview Houze `POST /api/app-reports` only, after Houze isolation passes |
| `ATHLETE_HOUZE_REPORT_HMAC_SECRET` | Same new preview secret as Houze `APP_REPORT_HMAC_SECRET` |

`GET /api/launch/status` must then show `deployment.supabaseProjectHost` for the new project, `deployment.demoMode` false, `billing.status` `disabled`, and `deployment.configuredAppOrigin` equal to the preview origin. The anon key appears only as the boolean `supabaseAnonKeyConfigured`.

Trusted authorization remains `app_metadata.role` of `athlete`, `coach`, or `admin` (`src/lib/auth/session-role.ts`). `user_metadata.role` is ignored.

## Ownership and cost

| Resource | Owner | Action |
| --- | --- | --- |
| Vercel projects `athlete-houze` and `vanta` | Team `athleteledger` | Set Preview and branch-scoped variables, then redeploy. No new Vercel project. |
| Neon database | Founder Neon account that already holds production host `ep-rough-shadow-adoal8x9-pooler.c-2.us-east-1.aws.neon.tech` | Create a separate non-production database or branch. Confirm the current Neon plan price before creating it. |
| Supabase | Founder Supabase account that already holds project ref `puwjpnmlfwaxtrjtxxsj` | Create one new project. Confirm whether it fits the current free-project quota or a paid plan before creating it. |
| Clerk | Founder Clerk application | Use or create a development instance and copy only `pk_test_` / `sk_test_` keys. |
| Preview HMAC | Founder, stored in Vercel Preview for both apps | Generate once. Do not reuse a production secret. |

This sprint does not create those resources and does not redeploy.

## Stop rule

Hosted Phase 2 stays stopped until the founder has created the isolated resources, set the variables above, redeployed both previews, and an independent unauthenticated read of `/api/healthz` and `/api/launch/status` matches this contract. A Vercel SSO wall, a health `ok: true`, or a passing GitHub Actions run is not that evidence.

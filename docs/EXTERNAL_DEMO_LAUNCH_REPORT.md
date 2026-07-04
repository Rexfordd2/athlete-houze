# External Demo Launch Report

> Template — fill in before/after external demo deployment. Do not store secrets in this file.

## Deployment metadata

| Field | Value |
| --- | --- |
| Commit hash | `<git rev-parse HEAD>` |
| Public URL | `https://your-demo-url.example` |
| Deploy target | Vercel / Netlify / Cloudflare / other |
| Deploy date (UTC) | `<YYYY-MM-DD>` |
| Operator | `<name>` |

## Environment mode

| Setting | Expected | Actual |
| --- | --- | --- |
| APP_ENV | `demo_readonly` | |
| NEXT_PUBLIC_DEMO_MODE | `true` | |
| ENABLE_DEMO_MUTATIONS | `false` | |
| ENABLE_DEMO_RESET | `false` | |
| AI_PROVIDER | `mock` | |
| DATABASE_URL | configured (rotated demo DB) | yes / no |
| SITE_URL | matches public URL | yes / no |

## Mutation status

- Demo mutations: disabled / enabled
- Demo reset: disabled / enabled
- Read-only external demo: yes / no

## Smoke checks

| Check | Result | Notes |
| --- | --- | --- |
| `npm run typecheck` | pass / fail | |
| `npm run lint` | pass / fail | |
| `npm run test` | pass / fail | |
| `npm run build` | pass / fail | |
| `npm run demo:smoke` | pass / fail | |
| `npm run predeploy:check` | pass / fail | |
| `npm run launch:check` | pass / fail | |
| `npm run external:qa` | pass / fail / skipped | |

## Route checks

| Route | Status | Pass |
| --- | --- | --- |
| `/api/healthz` | | |
| `/demo` | | |
| `/investor-package` | | |
| `/dashboard` | | |
| `/dashboard/demo` | | |
| `/dashboard/deployment` | | |
| `/dashboard/passport` | | |
| `/dashboard/pilot-proof` | | |
| `/dashboard/gtm-proof` | | |

## Privacy checks

| Check | Pass |
| --- | --- |
| No DATABASE_URL in responses | |
| No API keys in responses | |
| No raw contact emails/phones | |
| No raw Athlete Graph JSON dumps | |
| Health endpoint returns safe JSON only | |

## Banned claims checks

| Claim type | Detected |
| --- | --- |
| Guaranteed scholarship | no |
| Guaranteed NIL | no |
| Guaranteed followers | no |
| Guaranteed money | no |
| Guaranteed offer | no |
| NCAA approved | no |
| Injury proof | no |

## Known issues

- `<list any non-blocking issues>`

## Final decision

| Decision | Selected |
| --- | --- |
| **GO** — safe for external demo | ☐ |
| **NO-GO** — block deployment | ☐ |

**Rationale:** `<1–3 sentences>`

**Signed off by:** `<name>` **Date:** `<YYYY-MM-DD>`

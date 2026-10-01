# Deployment Checklist

Use this checklist before sharing a deployable demo link externally.

## Required Environment Variables

| Variable | Required | Safe default |
|----------|----------|--------------|
| `DATABASE_URL` | Yes (for SSR dashboards) | Placeholder in repo only |
| `DEMO_ATHLETE_ID` | Yes (after seed) | Seed UUID |
| `APP_ENV` | Recommended | `demo_readonly` |
| `NEXT_PUBLIC_DEMO_MODE` | Optional UI hint | `true` for demo |
| `ENABLE_DEMO_MUTATIONS` | Off by default | `false` |
| `ENABLE_DEMO_RESET` | Off by default | `false` |
| `SITE_URL` | Recommended | Your demo host |

Never commit real secrets. Never expose `DATABASE_URL` in client bundles or public endpoints.

## Safe Defaults

- `APP_ENV=demo_readonly`
- `ENABLE_DEMO_MUTATIONS=false`
- `ENABLE_DEMO_RESET=false`
- `NEXT_PUBLIC_DEMO_MODE=true` (UI hint only)

## Local Predeploy Commands

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npm run deployment:smoke
npm run demo:smoke
npm run predeploy:check
```

## Database Commands

```bash
npm run db:migrate
npm run db:seed
```

## Smoke Commands

```bash
npm run deployment:smoke   # DB, services, privacy, load warnings
npm run demo:smoke         # Demo readiness, route map, PII guards
```

## Manual Verification Checklist

- [ ] `/dashboard` loads
- [ ] `/dashboard/deployment` loads with no secrets in HTML
- [ ] `/api/healthz` returns safe JSON only
- [ ] `/dashboard/demo` works
- [ ] `/dashboard/passport` works
- [ ] `/dashboard/pilot-proof` works
- [ ] `/dashboard/gtm-proof` works
- [ ] Mutation buttons disabled in readonly demo mode
- [ ] `/dev/health` blocked or redacted in production/demo deploys

## Go / No-Go Before Sharing a Link

**Go** when:

- All predeploy checks pass
- Deployment readiness shows zero blockers
- Demo smoke passes (or documents known seed gaps)
- Readonly demo mode confirmed unless writable demo is intentional

**No-go** when:

- Secrets appear in logs, HTML, or API responses
- Demo reset enabled without explicit approval
- Blockers remain on deployment dashboard

---

## Recruiting Board Builder (external engine)

For production Cloudflare + external recruiting-engine service, use the dedicated checklist:

→ **`docs/RECRUITING_BOARD_PRODUCTION_DEPLOYMENT.md`**

**Private beta release lock:** **`docs/recruiting-board-private-beta.md`** (private beta ready; public production blocked until durable engine queue).

Minimum production env on the main app: `DATABASE_URL`, `RECRUITING_BOARD_SESSION_STORE=db`, `RECRUITING_ENGINE_MODE=external`, `RECRUITING_ENGINE_SERVICE_URL`, `RECRUITING_ENGINE_SERVICE_TOKEN`, with `ENABLE_DEMO_MUTATIONS=false` (real board builds do not require it) and coach-review flags off unless explicitly approved.

**Private beta:** run **one** recruiting-engine replica (in-memory queue). Durable queue upgrade plan: **`docs/RECRUITING_ENGINE_DURABLE_QUEUE_PLAN.md`**.

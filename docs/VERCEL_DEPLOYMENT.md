# Vercel Deployment — External Demo

> Founder-led read-only external demo. Not a full production launch.

## Prerequisites

1. Rotate demo database credentials if any real `DATABASE_URL` was ever committed — see [SECRET_ROTATION_NOTICE.md](./SECRET_ROTATION_NOTICE.md).
2. Run local gates: `npm run launch:check`
3. Prepare demo DB: `npm run db:migrate` && `npm run db:seed` (against demo-safe Postgres only).

## Required environment variables (Production)

Set in Vercel → Project → Settings → Environment Variables. **Never commit values.**

| Variable | Value |
| --- | --- |
| `APP_ENV` | `demo_readonly` |
| `NEXT_PUBLIC_DEMO_MODE` | `true` |
| `ENABLE_DEMO_MUTATIONS` | `false` |
| `ENABLE_DEMO_RESET` | `false` |
| `AI_PROVIDER` | `mock` |
| `DATABASE_URL` | `<rotated-demo-database-url>` (mark Sensitive) |
| `DEMO_ATHLETE_ID` | `00000000-0000-4000-8000-000000000001` |
| `SITE_URL` | `https://your-project.vercel.app` |

Do **not** add `OPENAI_API_KEY` for this demo unless intentionally testing non-mock AI later.

## CLI deploy (authenticated)

```bash
# Link project (once)
vercel link --yes --project athlete-houze

# Add env vars via Vercel dashboard or CLI (never print secrets)
vercel env add DATABASE_URL production --sensitive --yes
vercel env add APP_ENV production --yes --value demo_readonly
vercel env add NEXT_PUBLIC_DEMO_MODE production --yes --value true
vercel env add ENABLE_DEMO_MUTATIONS production --yes --value false
vercel env add ENABLE_DEMO_RESET production --yes --value false
vercel env add AI_PROVIDER production --yes --value mock
vercel env add DEMO_ATHLETE_ID production --yes --value 00000000-0000-4000-8000-000000000001

# Deploy
vercel --prod --yes

# After first deploy, set SITE_URL to the production alias and redeploy
vercel env add SITE_URL production --yes --value https://your-project.vercel.app
vercel --prod --yes
```

## Post-deploy verification

```bash
SITE_URL=https://your-project.vercel.app npm run external:qa
SITE_URL=https://your-project.vercel.app npm run launch:check
```

Live checks:

- `/api/healthz` — `appEnv: demo_readonly`, `demoMode: true`, no secrets
- `/demo` — deck thesis + “Momentum, not magic”
- `/investor-package` — demo data labeled “Not Real Traction”
- Mutation routes (`/api/demo/reset`, `/api/demo/prepare`, `/api/orchestration/run`) — **403**, no stack traces

## Manual dashboard deploy (no CLI)

1. Import `https://github.com/Rexfordd2/athlete-houze` in Vercel.
2. Framework: Next.js. Build: `npm run build`. Output: default.
3. Add environment variables above for **Production**.
4. Deploy → copy production URL → set `SITE_URL` → redeploy.
5. Run `external:qa` from your machine against the live URL.

## Do not deploy with

- `APP_ENV=local`
- `ENABLE_DEMO_MUTATIONS=true`
- `ENABLE_DEMO_RESET=true`
- `AI_PROVIDER=openai` (unless intentionally changed)
- Real email/SMS/payment integrations

## Related docs

- [EXTERNAL_DEMO_ENV_VARS.md](./EXTERNAL_DEMO_ENV_VARS.md)
- [EXTERNAL_DEMO_LAUNCH_REPORT.md](./EXTERNAL_DEMO_LAUNCH_REPORT.md)
- [FIRST_DEMO_CALL_CHECKLIST.md](./FIRST_DEMO_CALL_CHECKLIST.md)
- [DEMO_RUNBOOK.md](./DEMO_RUNBOOK.md)

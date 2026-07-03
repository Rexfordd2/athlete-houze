# Rollback Plan

## Revert the Last Commit

```bash
git revert HEAD
git push origin main
```

Or reset locally (only if not yet pushed):

```bash
git reset --hard HEAD~1
```

## Redeploy Prior Commit

1. Identify last known-good commit: `git log --oneline -5`
2. Revert or cherry-pick as needed.
3. Redeploy through your hosting provider (Vercel/Cloudflare/etc.) from the good commit.

## Disable Demo Mutations Immediately

Set in deployment environment:

```bash
ENABLE_DEMO_MUTATIONS=false
```

Redeploy or restart the app. Server guards block mutations even if UI was cached.

## Disable Demo Reset

```bash
ENABLE_DEMO_RESET=false
ENABLE_DEMO_MUTATIONS=false
```

## Recover Corrupted Demo Data

1. Disable mutations and reset: `ENABLE_DEMO_MUTATIONS=false`, `ENABLE_DEMO_RESET=false`
2. Re-run migrations if schema drift suspected: `npm run db:migrate`
3. Re-seed demo data: `npm run db:seed`
4. If writable demo was used, run **Prepare Demo** from `/dashboard/deployment` (mutations must be temporarily re-enabled in a controlled environment).

## Fall Back to Localhost Demo

```bash
cp .env.demo.example .env.local
# Set DATABASE_URL locally
npm run db:migrate
npm run db:seed
npm run dev
```

Local `APP_ENV=local` allows mutations for development without exposing public demo risk.

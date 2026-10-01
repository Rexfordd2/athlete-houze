# Secret Rotation Notice

## Historical exposure

`.env.example` previously contained a real database connection URL. If that URL was ever committed to git history, **rotate the database credential before external demo deployment**.

## Required rotation before external demo

1. **DATABASE_URL** — Create a dedicated demo-safe Postgres instance or rotate credentials on the existing Neon/host provider. Never reuse production credentials for public demo deployments.
2. **OPENAI_API_KEY** — Rotate if the key was ever committed or shared. External demo should use `AI_PROVIDER=mock` (or omit OpenAI entirely).
3. **RESEND_API_KEY** — Rotate if exposed. External demo does not require email sending.
4. **RECRUITING_ENGINE_SERVICE_TOKEN** — Rotate if the token was ever committed, logged, or shared. Update the Cloudflare app **and** the external engine service to the same new value, then restart both. Never put this token in `NEXT_PUBLIC_*` or client bundles. See `docs/RECRUITING_BOARD_PRODUCTION_DEPLOYMENT.md`.


## Safe placeholder policy

- `.env.example`, `.env.demo.example`, and `services/recruiting-engine/.env.example` must contain placeholders only (`USER`, `PASSWORD`, `HOST`, `replace-with-service-token`, `sk-placeholder-replace-me`).
- Never commit `.env.local`, `.env.production`, or provider secret files.
- Run `npm run launch:check` before every external deployment.


## Verification

After rotation:

1. Update deployment environment variables in Vercel/Netlify/Cloudflare (never in git).
2. Confirm `npm run external:qa` passes against `SITE_URL`.
3. Confirm `/api/healthz` returns safe JSON with no secret leaks.
4. Record rotation date in `docs/EXTERNAL_DEMO_LAUNCH_REPORT.md` (host only, no credentials).

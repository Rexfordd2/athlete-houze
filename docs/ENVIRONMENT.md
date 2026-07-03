# Environment Configuration

## APP_ENV Options

| Value | Purpose |
|-------|---------|
| `local` | Local development; mutations allowed by default |
| `test` | Vitest/CI |
| `preview_readonly` | Safest preview deploy; mutations disabled |
| `demo_readonly` | External founder demo; mutations disabled |
| `demo_writable` | Controlled writable demo; requires `ENABLE_DEMO_MUTATIONS=true` |
| `production` | Production app shell; demo mutations off unless explicitly enabled |

If unset, defaults to `local` (non-production) or `production` (production Node env).

## NEXT_PUBLIC_DEMO_MODE

Public UI hint that the app is in demo context. Does **not** enable mutations by itself.

## ENABLE_DEMO_MUTATIONS

Server-side guard for all demo/product mutations. Required for writable demo in deployed environments.

## ENABLE_DEMO_RESET

Requires `ENABLE_DEMO_MUTATIONS=true` **and** explicit confirmation in UI. Disabled by default in deployed environments.

## DATABASE_URL

- Required for dashboard SSR and smoke checks.
- Never returned in API responses, deployment dashboard, or health endpoints.
- Only presence (`dbConfigured: true/false`) is exposed.

## SITE_URL

Public canonical URL for share links and deployment checks. Only host label is shown in safe summaries.

## Secret Handling Rules

1. Never log raw `DATABASE_URL` or API keys.
2. Never expose secrets in `/api/healthz`, deployment dashboard, or public pages.
3. Use `.env.local` locally; use platform env vars in deploy targets.
4. Replace placeholders in `.env.example` — do not copy real credentials into docs.

## Examples (no real secrets)

```bash
# Safest external demo
APP_ENV=demo_readonly
NEXT_PUBLIC_DEMO_MODE=true
ENABLE_DEMO_MUTATIONS=false
ENABLE_DEMO_RESET=false
DATABASE_URL=postgresql://USER@HOST:5432/DATABASE?sslmode=require
SITE_URL=https://demo.example.com

# Internal writable demo (controlled)
APP_ENV=demo_writable
ENABLE_DEMO_MUTATIONS=true
ENABLE_DEMO_RESET=false
```

# Environment variables — Intelligence Spine

| Variable | Where | Purpose |
|----------|-------|---------|
| `APP_REPORT_TOKEN` | Athlete Houze server | Shared bearer for `POST /api/app-reports` |
| `APP_REPORT_HMAC_SECRET` | Athlete Houze server | HMAC signing secret (falls back to token if unset) |
| `APP_REPORT_TOKEN_NIL_ROSTER` | Athlete Houze server | Optional NIL-scoped bearer. Shared token still authenticates canary senders that omit `X-AH-Source`. |
| `APP_REPORT_HMAC_SECRET_NIL_ROSTER` | Athlete Houze server | Optional NIL-scoped HMAC. Falls back to the shared secret when unset. |
| `APP_REPORT_TOKEN_GAMESPEED` | Athlete Houze server | Optional GameSpeed-scoped bearer. Used only when `X-AH-Source` is `gamespeed` and a GameSpeed secret is configured. |
| `APP_REPORT_HMAC_SECRET_GAMESPEED` | Athlete Houze server | Optional GameSpeed-scoped HMAC. Falls back to the shared secret when unset. |
| `APP_REPORT_ALLOWED_ORIGINS` | Athlete Houze server | Comma-separated Origin allowlist for browser callers |
| `APP_REPORT_RATE_LIMIT` | Athlete Houze server | Max requests per window (default 60) |
| `APP_REPORT_RATE_WINDOW_MS` | Athlete Houze server | Window ms (default 60000) |
| `AI_INTERPRETER_URL` | Athlete Houze server | Optional external explainer URL (schema still validated locally) |
| `ATHLETE_HOUZE_REPORT_URL` | Vanta / NIL Roster servers | Full ingest URL |
| `ATHLETE_HOUZE_REPORT_TOKEN` | Vanta / NIL Roster servers | Must match Houze token |
| `ATHLETE_HOUZE_REPORT_HMAC_SECRET` | Vanta / NIL Roster servers | Must match Houze HMAC secret |

Placeholders only in `.env.example` — never commit real secrets.

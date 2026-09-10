# Environment variables — Intelligence Spine

| Variable | Where | Purpose |
|----------|-------|---------|
| `APP_REPORT_TOKEN` | Athlete Houze server | Shared bearer for Vanta / NIL Roster `POST /api/app-reports` |
| `APP_REPORT_HMAC_SECRET` | Athlete Houze server | HMAC signing secret for shared sources |
| `APP_REPORT_TOKEN_GAMESPEED` | Athlete Houze server | Source-scoped bearer for GameSpeed |
| `APP_REPORT_HMAC_SECRET_GAMESPEED` | Athlete Houze server | Source-scoped HMAC for GameSpeed (`X-AH-Source: gamespeed`) |
| `APP_REPORT_ALLOWED_ORIGINS` | Athlete Houze server | Comma-separated Origin allowlist for browser callers |
| `APP_REPORT_RATE_LIMIT` | Athlete Houze server | Max requests per window (default 60) |
| `APP_REPORT_RATE_WINDOW_MS` | Athlete Houze server | Window ms (default 60000) |
| `AI_INTERPRETER_URL` | Athlete Houze server | Optional external explainer URL (schema still validated locally) |
| `ATHLETE_HOUZE_REPORT_URL` | Vanta / NIL Roster / GameSpeed servers | Full ingest URL |
| `ATHLETE_HOUZE_REPORT_TOKEN` | Vanta / NIL Roster servers | Must match Houze shared token |
| `ATHLETE_HOUZE_REPORT_HMAC_SECRET` | Vanta / NIL Roster / GameSpeed servers | Must match the source-scoped Houze HMAC secret |

Placeholders only in `.env.example` — never commit real secrets.

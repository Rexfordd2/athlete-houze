# Football Beta — Operations Runbook

**Stack:** Next.js 16 + OpenNext Cloudflare Workers + Postgres + optional external recruiting-engine  
**Do not deploy from this document alone** — pair with `docs/FOOTBALL_BETA_RELEASE_CHECKLIST.md` go/no-go.  
**This Phase 13 prep pass did not deploy and did not apply production migrations.**

---

## 1. Inventory

| Item | Value |
|------|-------|
| Repo branch (QA) | `feat/mvp-static-shell` |
| Origin | `https://github.com/Rexfordd2/athlete-houze.git` |
| Worker name | `athlete-houze` |
| Config | `wrangler.jsonc`, `open-next.config.ts` |
| Compatibility | `nodejs_compat`, date `2025-06-20` |
| workers.dev | `https://athlete-houze.athlete-houze.workers.dev` |
| Target apex | `https://athletehouze.com` (**blocked** — DNS 100117) |
| Migration journal head (repo) | `0017_privacy_consent_and_dsar` |
| App DB observed journal (2026-07-14) | Through **`0014`** only |

---

## 2. Environment variables

Placeholders only. Set secrets in Wrangler / host — never commit.

### Core

| Variable | Prod guidance |
|----------|----------------|
| `DATABASE_URL` | Required Postgres URL (`sslmode=require`) |
| `DEMO_ATHLETE_ID` | Demo UUID after seed; do not store real minors on this id |
| `APP_ENV` | `production` or `demo_readonly` for public demos |
| `SITE_URL` | Public HTTPS origin for QA (`workers.dev` or apex) |
| `NEXT_PUBLIC_SITE_URL` | Build-time canonical/OG (`https://athletehouze.com`) |

### Safety defaults (public / pilot)

```env
ENABLE_DEMO_MUTATIONS=false
ENABLE_DEMO_RESET=false
ENABLE_OPERATOR_UI=false
ENABLE_PARSE_EXISTING=false
ENABLE_RECRUITING_BOARD_DEV_SEED=false
ENABLE_RECRUITING_BOARD_INTERNAL_DIAGNOSTICS=false
ENABLE_DEV_HEALTH=false
ENABLE_COACH_REVIEW=false
NEXT_PUBLIC_ENABLE_COACH_REVIEW=false
ALLOW_DEMO_GRAPH_SEED=
SEED_ATHLETE_GRAPH=
```

Optional operator unlock (soft gate, not AuthN):

```env
OPERATOR_ACCESS_TOKEN=replace-with-operator-token
```

### Recruiting Board (Workers)

```env
RECRUITING_BOARD_SESSION_STORE=db
RECRUITING_ENGINE_MODE=external
RECRUITING_ENGINE_SERVICE_URL=https://recruiting-engine.example.com
RECRUITING_ENGINE_SERVICE_TOKEN=replace-with-service-token
```

### Optional Resend (lead form)

```env
RESEND_API_KEY=
INVESTOR_NOTIFICATION_EMAIL=
RESEND_FROM_EMAIL=Athlete Houze <briefing@athletehouze.com>
```

References: `.env.example`, `.env.demo.example`, `docs/ENVIRONMENT.md`, `docs/EXTERNAL_DEMO_ENV_VARS.md`, `docs/RECRUITING_BOARD_PRODUCTION_DEPLOYMENT.md`.

### Wrangler / bindings

- Assets: `ASSETS` maps to `.open-next/assets`
- Custom domain routes declared in `wrangler.jsonc`
- Secrets: `npx wrangler secret put <NAME>`
- No D1/KV/R2 bindings required for current Worker config

---

## 3. Database backup method

**Before any production or shared-pilot migrate:**

1. Confirm target is not an unbacked production cutover.
2. Take a provider snapshot or logical dump.

### Neon (observed host class for `.env.local`)

- Use Neon console Point-in-Time Recovery / branch / snapshot before migrate.
- Optionally create a Neon branch from current HEAD, apply `0015`–`0017` there first, run smoke, then decide on primary.

### Logical dump (generic Postgres)

```bash
pg_dump "$DATABASE_URL" --format=custom --file="athlete-houze-pre-0015.dump"
```

Restore:

```bash
pg_restore --clean --if-exists --no-owner --dbname="$DATABASE_URL" athlete-houze-pre-0015.dump
```

Store dumps outside the git repo. Redact URLs in tickets.

### Contact lake

- Do not delete `tools/football-contact-engine/outputs/` as a backup.
- Engine `--backup-contact-lake` is operator tooling, not app deploy backup.

---

## 4. Migration plan (additive)

### Current state

| DB | Journal |
|----|---------|
| Repo | `0000` … `0017` |
| App/Neon (2026-07-14 check) | Through `0014` |
| Pending | `0015_athlete_graph_progressive`, `0016_support_team_collaboration`, `0017_privacy_consent_and_dsar` |

### Safe validation config

`drizzle.config.ts` injects `.env.local`. For disposable QA use:

```powershell
npx drizzle-kit push --force --config=drizzle.disposable.config.ts
npx drizzle-kit migrate --config=drizzle.disposable.config.ts
```

`drizzle.disposable.config.ts` targets local Docker Postgres on `127.0.0.1:55433` only.

### Empty database caveat

Full journal migrate on a brand-new empty DB fails historically before progressive tags. Do not use empty-DB migrate as a green gate. Production-like DBs already at `0014` should migrate pending tags after backup.

### Recommended apply order (when authorized)

1. Backup / Neon branch
2. Point migrate tool at verified pilot URL
3. Apply pending: `0015` then `0016` then `0017`
4. Verify progressive graph, stakeholder invitations, `consent_records`, `data_subject_requests`
5. Smoke app against pilot
6. Only then schedule production apply + Worker deploy
7. Never run `ALLOW_DEMO_GRAPH_SEED` / full `db:seed` on production with real data

Rollback: `docs/FOOTBALL_BETA_ROLLBACK.md`, `docs/ATHLETE_GRAPH_ROLLBACK.md`.

---

## 5. Preview command (no production deploy)

```powershell
cd "c:\Users\13109\Desktop\Athlete Houze"
npm run lint
npm run typecheck
npm run build:sites
# Wrangler local secrets (gitignored). Never commit real values:
Copy-Item .env.local .dev.vars -Force
npm run preview:sites
```

`preview:sites` runs `opennextjs-cloudflare preview` (default `http://127.0.0.1:8787`).

**Windows note:** stop the preview process before re-running `build:sites` — `.open-next/assets` can stay `EBUSY` while workerd holds the folder.

**DB note:** if `GET /api/healthz` reports `dbReachable:false`, athlete SSR should show timeouts/empty states (not hang). Board builds that need Postgres will return JSON 503 until the Worker can reach `DATABASE_URL`.

Evidence template: `docs/FOOTBALL_BETA_PREVIEW_SMOKE_RESULTS.md`.

Optional disposable schema check:

```powershell
docker run -d --name athlete-houze-beta-migrate-tmp -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=athlete_houze_beta_tmp -p 55433:5432 postgres:16
npx drizzle-kit push --force --config=drizzle.disposable.config.ts
```

---

## 6. Production deploy command (do not run until go/no-go passes)

```powershell
cd "c:\Users\13109\Desktop\Athlete Houze"
npm run predeploy:check
$env:NEXT_PUBLIC_SITE_URL="https://athletehouze.com"
npm run build:sites
npm run deploy:sites
```

Post-deploy:

```powershell
$env:SITE_URL="https://athlete-houze.athlete-houze.workers.dev"
npm run external:qa
npm run launch:check
```

Windows path-with-spaces note: see `DEPLOYMENT.md`.

---

## 7. Domain operations

1. Zone `athletehouze.com` must stay on Cloudflare nameservers.
2. Delete only conflicting apex A/AAAA (parking). Keep MX/TXT/email.
3. Attach Worker custom domains for apex and `www`.
4. Redirect Rule: `www` to apex 301.
5. Scripted helper (needs Zone DNS Edit token): `scripts/fix-custom-domain-dns.ps1`
6. Until fixed, share workers.dev only.

---

## 8. External recruiting engine (private pilot)

- Single replica (in-memory queue) — see `docs/RECRUITING_ENGINE_DURABLE_QUEUE_PLAN.md`
- Health: `GET /health` (no secrets)
- Match `RECRUITING_ENGINE_SERVICE_TOKEN` with Worker secret

---

## 9. Incident quick actions

| Issue | Action |
|-------|--------|
| Mutations live on public demo | Kill switches in rollback doc |
| Operator UI public | `ENABLE_OPERATOR_UI=false`, unset token |
| Dashboard 500 | Check `DATABASE_URL` binding, `/api/healthz`, Worker logs (redacted) |
| Board builds stuck | Engine health + `ENABLE_RECRUITING_BOARD_BUILDS` |
| Suspected PII in logs | Rotate if secret; confirm redactors; disable verbose health |

---

## 10. Related docs

| Doc | Use |
|-----|-----|
| `DEPLOYMENT.md` / `SITE-HANDOFF.md` / `RELEASE-CHECKLIST.md` | Historical RC-4C deploy notes |
| `docs/ROLLBACK_PLAN.md` | Generic kill switches |
| `docs/SECRET_ROTATION_NOTICE.md` | Credential exposure |
| `docs/TRUST_AND_SAFETY_REVIEW.md` | Youth trust matrix |
| `docs/LEGAL_REVIEW_QUEUE.md` | Counsel queue |

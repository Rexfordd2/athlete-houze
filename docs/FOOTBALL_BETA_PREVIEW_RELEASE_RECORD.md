# Football Beta — Remote Preview Release Record

**Classification:** Isolated Cloudflare preview only — **not** production.  
**Created:** 2026-07-15  
**Updated:** 2026-07-16 (athlete ownership preview deploy + Worker Neon connectivity fixes at `b61d9e6`)  
**This document never contains secrets, connection strings, or private athlete information.**

### Preview athlete ownership verification (`b61d9e6`)

| Field | Value |
|-------|--------|
| Starting SHA (this phase) | `28ae1950fe1acc0849156901919bee463f7d8cc9` |
| Final application SHA | `b61d9e6ee88da990c49ac8cb9d429a3ba2c85eff` |
| Preview Worker | `athlete-houze-football-beta-preview` |
| Preview URL | `https://athlete-houze-football-beta-preview.athlete-houze.workers.dev` |
| Worker version | `9be801ec-1428-4bba-9e02-fcbdf8c5a9f4` |
| `healthz` | `ok:true`, `APP_ENV=preview`, `dbConfigured:true`, `dbReachable:true` |
| Anonymous build → claim | PASS (HTTP 202; `claimToken` present; engine soft-fails against placeholder URL) |
| Automated ownership/claim tests | PASS (`ownership.test.ts` + auth identity/check slices) |
| Interactive User A / User B Clerk smoke | **NOT VERIFIED** — requires operator synthetic Clerk users + email/CAPTCHA boundary |
| Production Worker / DNS / DB | Untouched (`athlete-houze` remains `309aae47-5090-4d7f-8ef0-f4b8a65a700f`) |
| Historical `0003` empty-DB migrate | Remains production blocker |
| Counsel Privacy/Terms | Remains private-pilot blocker |

**Worker connectivity fixes in this phase (preview-only):**

- Allow Recruiting Board builds under `APP_ENV=preview` when external+db config is ready (keep `preview_readonly` / `demo_readonly` blocked).
- Use Neon serverless HTTP on Cloudflare Workers (`CLOUDFLARE_WORKERS=1`); strip `channel_binding` for Worker HTTP.
- Load recruiting sessions via singleton Neon SQL on Workers; skip child Drizzle SELECTs to stay under Worker subrequest limits.

### Preview ownership migration verification (`97271b8`)

| Field | Value |
|-------|--------|
| Candidate SHA | `97271b8547feb8c5cbdcdb4230e18954fc74e7a0` |
| Migration | `0018_authenticated_athlete_ownership` |
| Preview DB project | `broad-smoke-50912630` |
| Journal | `0018` present exactly once (hash match); no historical re-run |
| Production Worker / DNS / DB | Untouched |

---

## Candidate

| Field | Value |
|-------|--------|
| Branch | `feat/mvp-static-shell` |
| Starting SHA (ownership deploy phase) | `28ae1950fe1acc0849156901919bee463f7d8cc9` |
| Final deployed code SHA | `b61d9e6ee88da990c49ac8cb9d429a3ba2c85eff` |
| Remote match | Local HEAD = `origin/feat/mvp-static-shell` |
| Working tree at deploy | Clean |

---

## Deployment

| Field | Value |
|-------|--------|
| Preview Worker | `athlete-houze-football-beta-preview` |
| Preview URL | `https://athlete-houze-football-beta-preview.athlete-houze.workers.dev` |
| Code deployment version | `9be801ec-1428-4bba-9e02-fcbdf8c5a9f4` |
| Code deployment time (UTC) | 2026-07-16 |
| Custom domains | **None** |
| Production routes | **None** on preview |
| Production Worker | Unchanged |

### Rollback / removal

```powershell
npx wrangler delete --config wrangler.preview.jsonc --name athlete-houze-football-beta-preview
```

Does not affect production Worker, production database, DNS, apex, or www.

---

## Preview database

| Field | Value |
|-------|--------|
| Provider | Neon (Postgres) |
| Project | `athlete-houze-football-beta-preview` (`broad-smoke-50912630`) |
| Database | `athlete_houze_football_beta_preview` |
| Schema posture | Journal head `0018_authenticated_athlete_ownership` |
| Ownership tables | `athlete_user_relationships`, `anonymous_athlete_claims`, `ownership_audit_events` |
| Production data copied | **No** |
| Production database touched | **No** |

**Schema warning (required):**

> Preview base schema was historically created using preview-only schema push because the historical migration chain fails at 0003 on an empty database. Migration 0018 was applied additively on the existing preview DB. This is not approved for production.

---

## Remaining before private-pilot readiness

- Interactive User A / User B ownership claim smoke on preview Clerk (operator)
- Live external recruiting engine URL for preview (placeholder currently soft-fails; claims still issue)
- Production migration-chain resolution for `0003` (separate phase)
- Counsel Privacy/Terms readiness for production private save
- Production deploy remains blocked

No legal compliance claim.

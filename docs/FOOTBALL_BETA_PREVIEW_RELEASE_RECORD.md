# Football Beta — Remote Preview Release Record

**Classification:** Isolated Cloudflare preview only — **not** production.  
**Created:** 2026-07-15  
**Updated:** 2026-07-16 (preview ownership migration verified at `97271b8`; Worker redeploy of that SHA pending)  
**This document never contains secrets, connection strings, or private athlete information.**

### Preview ownership migration verification (`97271b8`)

| Field | Value |
|-------|--------|
| Candidate SHA | `97271b8547feb8c5cbdcdb4230e18954fc74e7a0` |
| Migration | `0018_authenticated_athlete_ownership` |
| Preview DB project | `broad-smoke-50912630` |
| Preview DB branch | `main` (`br-dry-salad-attu9laa`) |
| Database | `athlete_houze_football_beta_preview` |
| Restore branch | `pre-ownership-migration-97271b8` (`br-aged-butterfly-atus4fea`) |
| Journal | `0018` present exactly once (hash match); no historical re-run |
| Apply method | Additive preview SQL (`scripts/preview-db-migrate-0018.ts`); verified this phase without re-executing DDL |
| Schema / security / preservation | PASS (synthetic adult preview-qa only) |
| Post-migration gates | Identity + ownership tests PASS; preview DB guard PASS; `npm run predeploy:preview` PASS |
| Worker deploy this phase | **No** |
| Production Worker / DNS / DB | Untouched |
| Historical `0003` empty-DB migrate | Remains production blocker |
| Next action | Deploy candidate `97271b8` to preview Worker |

### Authenticated athlete ownership (post-`b858c64`)

| Field | Value |
|-------|--------|
| Application SHA (prior ownership deploy) | `82ea76d041ccd474344512fd7648b524514ca7f0` |
| Migration | `0018_authenticated_athlete_ownership` (preview additive SQL) |
| Preview Worker version (prior) | `da8e628d-de88-4520-b1fa-8a3bfef62b30` |
| Identity | Clerk subject → `users.clerk_subject` |
| Relationships | `athlete_user_relationships` |
| Claims | `anonymous_athlete_claims` (hash-only) |
| Demo ownership | Blocked on private paths |
| Dual-user interactive smoke | **Pending** (requires synthetic Clerk users) |
| Production Worker / DNS / DB | Untouched |
| Detail | `docs/PRODUCTION_AUTHORIZATION_MODEL.md` |

### Clerk authentication foundation (post-`4015172`)

| Field | Value |
|-------|--------|
| Package | `@clerk/nextjs@7.5.18` |
| Env loader | `run-with-preview-env.ts` → `.env.preview.local` |
| Interception | `src/middleware.ts` Edge (private athlete surfaces + canary) |
| Production Worker / DNS / DB | Untouched by this phase |
| Detail | `docs/AUTH_PROVIDER_SETUP_STATUS.md` |

---

## Candidate

| Field | Value |
|-------|--------|
| Branch | `feat/mvp-static-shell` |
| Starting SHA (ownership phase) | `b858c642f88555a7e6a171a5f57f25733df2c554` |
| Final deployed code SHA | `82ea76d041ccd474344512fd7648b524514ca7f0` |
| Remote match | Local HEAD = `origin/feat/mvp-static-shell` at deploy time |
| Working tree at deploy | Clean |

---

## Deployment

| Field | Value |
|-------|--------|
| Preview Worker | `athlete-houze-football-beta-preview` |
| Preview URL | `https://athlete-houze-football-beta-preview.athlete-houze.workers.dev` |
| Code deployment version | `da8e628d-de88-4520-b1fa-8a3bfef62b30` |
| Code deployment time (UTC) | 2026-07-16 |
| Anonymous smoke | `/football` 200; `/api/auth/check` 401; unauthenticated `/dashboard` denied |
| Cloudflare classification | Preview Worker on workers.dev only |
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
| Host family (non-secret) | `ep-spring-base-atxgcqmq` |
| Schema posture | Journal head `0018_authenticated_athlete_ownership` (verified at `97271b8`) |
| Ownership tables | `athlete_user_relationships`, `anonymous_athlete_claims`, `ownership_audit_events` |
| `users` columns | `clerk_subject`, `account_status` |
| Preview apply method | Additive SQL via `scripts/preview-db-migrate-0018.ts` (no wipe) |
| Restore branch | `pre-ownership-migration-97271b8` (`br-aged-butterfly-atus4fea`) |
| Production data copied | **No** |
| Production database touched | **No** |

**Schema warning (required):**

> Preview base schema was historically created using preview-only schema push because the historical migration chain fails at 0003 on an empty database. Migration 0018 was applied additively on the existing preview DB. This is not approved for production.

---

## Remaining before private-pilot readiness

- Deploy candidate `97271b8` to the isolated preview Worker (ownership migration already on preview DB)
- Interactive User A / User B ownership claim smoke on preview Clerk
- Production migration-chain resolution for `0003` (separate phase)
- Counsel Privacy/Terms readiness for production private save
- Production deploy remains blocked

No legal compliance claim.

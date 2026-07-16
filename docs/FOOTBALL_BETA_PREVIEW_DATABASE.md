# Football Beta — Preview Database

**Purpose:** Isolated non-production Postgres for the football-beta Cloudflare preview Worker.  
**Created:** 2026-07-15  
**This document never contains connection strings, passwords, tokens, or private athlete information.**

---

## Provider and identifier

| Field | Value |
|-------|--------|
| Provider | Neon (Postgres) |
| Neon organization | `org-long-salad-81827192` |
| Neon project name | `athlete-houze-football-beta-preview` |
| Neon project id | `broad-smoke-50912630` |
| Branch | `main` (`br-dry-salad-attu9laa`) |
| Database name | `athlete_houze_football_beta_preview` |
| Region | `aws-us-east-1` |
| Endpoint family (non-secret) | `ep-spring-base-atxgcqmq` (`*.c-9.us-east-1.aws.neon.tech`) |
| Environment classification | **preview / non-production** |
| Remotely reachable | Yes — public Neon host with `sslmode=require` (Worker-compatible) |

Production Neon project remains separate: `spring-king-25884763` / branch `production` / host family `ep-rough-shadow-adoal8x9`.

---

## Non-production proof (independent signals)

1. **Distinct Neon project id** — `broad-smoke-50912630` ≠ production `spring-king-25884763`
2. **Distinct database name** — `athlete_houze_football_beta_preview` ≠ production `neondb`
3. **Distinct endpoint host family** — `ep-spring-base-atxgcqmq` ≠ `ep-rough-shadow-adoal8x9`
4. **Operator attestation** — `PREVIEW_DATABASE_ASSERTION=confirmed_non_production`
5. **Production host fingerprint guard** — `PRODUCTION_DATABASE_HOST_FINGERPRINT` set to the production pooler hostname; predeploy fails if `DATABASE_URL` host matches
6. **Empty before schema prepare** — zero athlete rows prior to migrations; no production clone/branch data copy

Schema-only Neon branching from the production project was attempted first and **rejected by Neon** (`legacy web access role do not support schema-only branches`). A new isolated Neon project was created instead (Option C).

---

## Migration state

| Item | Value |
|------|--------|
| Latest journal tag | `0018_authenticated_athlete_ownership` |
| Method (base through `0017`) | Empty-DB `drizzle-kit migrate` fails historically at `0003` (`action_status` cast). Preview used disposable wipe → `drizzle-kit push --force --config=drizzle.preview.config.ts` → apply `0015` catalog `INSERT`s → stamp `drizzle.__drizzle_migrations` hashes through journal head |
| `0015` | Applied (tables + 16 attribute catalog rows + seed audit) |
| `0016` | Applied (support-team / invitation schema present, including `authorized_domains`) |
| `0017` | Applied (`consent_records`, `data_subject_requests`) |
| `0018` | Applied additively via `scripts/preview-db-migrate-0018.ts` (no wipe; no historical re-run). Verified at candidate `97271b8` |
| Production data copied | **No** |
| Production database modified | **No** |

Commands (local operator; requires gitignored `.env.preview.local`):

```powershell
npx tsx scripts/preview-db-migrate.ts
npx tsx scripts/preview-db-migrate-0018.ts
npx tsx scripts/preview-db-persistence.ts
npx tsx scripts/preview-db-guard-matrix.ts
```

Safe Drizzle target: `drizzle.preview.config.ts` (loads **only** `.env.preview.local`, refuses production host family).

---

## Ownership migration verification (candidate `97271b8`, 2026-07-16)

| Field | Value |
|-------|--------|
| Candidate SHA | `97271b8547feb8c5cbdcdb4230e18954fc74e7a0` |
| Migration | `0018_authenticated_athlete_ownership` |
| Neon project | `broad-smoke-50912630` (`athlete-houze-football-beta-preview`) |
| Neon branch (live) | `main` (`br-dry-salad-attu9laa`) |
| Database | `athlete_houze_football_beta_preview` |
| Host family | `ep-spring-base-atxgcqmq` |
| Environment | preview / `PREVIEW_DATABASE_ASSERTION=confirmed_non_production` |
| Journal before this phase | Already stamped through `0018` (19 rows; hash match once) |
| Journal after this phase | Unchanged — `0018` exactly once; no older migration re-executed |
| Application method | Additive SQL via `scripts/preview-db-migrate-0018.ts` (prior apply). This phase **did not** re-run `CREATE TYPE` (would fail); verified schema + behavior only |
| Schema push used | **No** |
| Historical migrations `0001`–`0017` executed | **No** |
| Restore branch | `pre-ownership-migration-97271b8` (`br-aged-butterfly-atus4fea`) from preview `main` |
| Restore procedure | Point a throwaway connection at the restore-branch endpoint, or Neon console → branch → reset/compare; never restore onto production |
| Cleanup | `npx neonctl branches delete br-aged-butterfly-atus4fea --project-id broad-smoke-50912630` when no longer needed |
| Schema verification | PASS (Clerk mapping, relationships, claims hash-only, FKs, indexes, audit) |
| Security verification | PASS (synthetic adult `preview-qa-*` rows only; ownership store + auth services) |
| Data preservation | PASS (consent / Journey observations / stakeholder links unchanged; only documented synthetic ownership rows added) |
| Production database touched | **No** |
| Historical empty-DB migrate `0003` | Remains a **production blocker** |
| Next action | Deploy candidate `97271b8` to the isolated preview Worker (not done in this phase) |

---

## Persistence verification

Labeled `preview-qa-*` synthetic rows only (retained for inspection; no broad delete).

| Check | Result |
|-------|--------|
| Recruiting session | PASS |
| Saved board target | PASS |
| Progressive profile enrichment request | PASS |
| Eight Journey domain observations | PASS |
| Evidence | PASS |
| Barriers | PASS |
| Consent (preview legal versions) | PASS |
| Support-team relationship | PASS |
| Invitation create + revoke | PASS |
| Visibility filtering | PASS |
| Audit records | PASS |
| Reconnect durability | PASS |
| Cross-athlete isolation | PASS |
| Passport / public projection excludes private evidence | PASS |

---

## Required secrets / variables (names only)

| Name | Required | Notes |
|------|----------|-------|
| `DATABASE_URL` | Yes | Preview Neon pooled URL only — set in `.env.preview.local` and later as Wrangler preview secret |
| `PREVIEW_DATABASE_ASSERTION` | Yes | Exact value `confirmed_non_production` |
| `PRODUCTION_DATABASE_HOST_FINGERPRINT` | Recommended | Production hostname only |
| `APP_ENV` | Yes | `preview` |
| `RECRUITING_BOARD_SESSION_STORE` | Yes | `db` |
| `DEMO_ATHLETE_ID` | Yes | Preview-only UUID |
| `RECRUITING_ENGINE_SERVICE_URL` | Yes | Prefer non-production engine; placeholder allowed for predeploy presence |
| `RECRUITING_ENGINE_SERVICE_TOKEN` | Yes | Prefer non-production token; placeholder allowed for predeploy presence |
| `LEGAL_*` | For private-save QA | Preview legal versions configured locally |
| Kill switches | Yes | Remain `false` (also in `wrangler.preview.jsonc`) |
| `SITE_URL` | After first Worker deploy | Preview workers.dev URL — **intentionally deferred** until deployment |

Local convention: copy `.env.preview.example` → `.env.preview.local` (gitignored via `.env*`).

---

## Connection limits

- Neon free/launch compute autoscales; preview project created at low CU (0.25).
- Prefer **pooled** connection string for Cloudflare Workers.
- Keep Worker concurrency modest; avoid long-lived Node pool sizes larger than Neon allows.
- Suspend-on-idle is acceptable for preview; first request may cold-start the compute.

---

## Cleanup / deletion

Delete the entire preview Neon project (independent of production):

```powershell
npx neonctl projects delete broad-smoke-50912630 --org-id org-long-salad-81827192
```

Or delete via Neon console → project `athlete-houze-football-beta-preview`.

Also remove local `.env.preview.local` and any Wrangler preview `DATABASE_URL` secret after teardown.

---

## Rollback

- Application: leave preview Worker undeployed or delete preview Worker only (`wrangler.preview.jsonc`).
- Database: delete the preview Neon project; production project untouched.
- Do **not** point production secrets at this database.
- Do **not** restore preview dumps onto production.

---

## Explicit statements

- Production athlete data was **not** copied into preview.
- The production Neon database was **not** modified during this preparation.
- No preview Worker deploy was performed as part of this database readiness pass.

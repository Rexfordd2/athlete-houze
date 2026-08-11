# Migrations 0015–0017 Validation Report

**Date:** 2026-07-14  
**Branch:** `feat/mvp-static-shell`  
**Validator HEAD:** current working tree at validation time  
**Rules:** `docs/FOOTBALL_BETA_DEVELOPMENT_RULES.md`, `docs/ATHLETE_GRAPH_MIGRATION_PLAN.md`, `docs/FOOTBALL_BETA_OPERATIONS_RUNBOOK.md`  
**Production apply:** **Not performed** (this pass)

---

## Executive verdict

| Gate | Result |
|------|--------|
| Static inspection of `0015`–`0017` SQL | **Pass** — additive only; no DROP/TRUNCATE |
| Journal ↔ SQL file consistency | **Pass** — tags `0015`→`0016`→`0017` contiguous |
| Drizzle schema ↔ migration tables | **Pass** (symbol/table presence) — see drift notes |
| Meta snapshots for `0015`–`0017` | **Warn** — only `meta/0000_snapshot.json` exists |
| Disposable Docker Postgres E2E (`:55433`) | **Blocked** — Docker Desktop Linux engine API returned HTTP 500; port `55433` refused |
| Production / app DB migrate | **Not run** (intentional) |

**Go/no-go for production migrate:** **No-go until disposable E2E Path A + Path B (0014→0017) are recorded green** on a recovered Docker Desktop (or Neon *branch* clone at journal `0014`). Static review found **no migration corrections required**.

Re-run when Docker is healthy:

```powershell
docker run -d --name athlete-houze-beta-migrate-tmp `
  -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=athlete_houze_beta_tmp `
  -p 55433:5432 postgres:16
npx tsx scripts/validate-migrations-0015-0017.ts
npx tsx scripts/validate-migrations-0015-0017-e2e.ts
```

---

## 1. Per-migration inspection

### 1.1 `0015_athlete_graph_progressive`

| Field | Detail |
|-------|--------|
| **Purpose** | Phase 4 durable Athlete Graph: eight domains, visibility, observations, evidence, goals/barriers, stakeholder links, enrichment, engagement, audit + football-first **attribute catalog** seed |
| **Enums created** | `athlete_graph_domain` (8), `athlete_data_visibility` (6), `observation_source`, `observation_value_type`, `evidence_kind`, `domain_goal_status`, `domain_barrier_status`, `enrichment_request_status`, `stakeholder_role`, `stakeholder_link_status`, `trend_direction`, `trend_window`, `graph_audit_action` (base values only — invite_* added in 0016) |
| **Tables** | `athlete_graph_attribute_definitions`, `athlete_graph_evidence`, `athlete_observations`, `athlete_domain_goals`, `athlete_domain_barriers`, `athlete_graph_action_bindings`, `athlete_domain_assessment_links`, `athlete_domain_trends`, `athlete_stakeholder_links`, `athlete_profile_enrichment_requests`, `athlete_engagement_evidence`, `athlete_graph_audit_events` |
| **Notable columns** | Per-row `visibility`; observation value union columns; `archived_at` soft-delete; jsonb `metadata` defaults `'{}'` |
| **Indexes** | Domain/visibility/time btree indexes; unique `(domain, attribute_key)` on defs; unique action-domain binding; partial unique stakeholder `(athlete_id,user_id,role)` while invited/active/paused |
| **FKs** | All `ON DELETE no action ON UPDATE no action` → `athletes`, `users`, `guardians`, `autopilot_actions`, passport/performance tables as applicable |
| **Defaults** | `gen_random_uuid()`, `now()`, boolean/json defaults; goal/barrier/enrichment status defaults |
| **Nullability** | `athlete_id` required on almost all graph rows; audit `athlete_id` **nullable** (catalog seed) |
| **Destructive ops** | **None** |
| **Data backfills** | Fixed UUID catalog rows (16 attributes across 8 domains) + one `seed_import` audit row (`actor_label=migration:0015-athlete-graph-progressive`). **No** demo athlete PII |
| **Locking risk** | Moderate on busy DB: many `CREATE TYPE`/`CREATE TABLE`/`CREATE INDEX` — prefer maintenance window; indexes are non-`CONCURRENTLY` |
| **Rollback** | Drop objects per `docs/ATHLETE_GRAPH_ROLLBACK.md` (disposable/pilot only). Prefer backup restore on production |
| **App compatibility** | Matches `src/db/schema/athlete-graph.ts`. Code tolerates missing tables via file-store/empty paths until migrate. Catalog seed IDs are stable |

### 1.2 `0016_support_team_collaboration`

| Field | Detail |
|-------|--------|
| **Purpose** | Phase 8 invitation + check-in durability on top of `athlete_stakeholder_links` |
| **Enum changes** | `ALTER TYPE graph_audit_action ADD VALUE IF NOT EXISTS` for `invite_issued`, `invite_accepted`, `invite_expired`, `role_change`, `operator_access` |
| **New enums** | `stakeholder_invitation_status`, `stakeholder_delivery_channel`, `stakeholder_delivery_status`, `support_check_in_kind`, `support_check_in_request_status` |
| **Tables** | `athlete_stakeholder_invitations`, `athlete_support_check_in_requests`, `athlete_support_check_ins` |
| **Column add** | `athlete_stakeholder_links.authorized_domains jsonb NOT NULL DEFAULT '[]'` (`IF NOT EXISTS`) |
| **Indexes** | Unique `token_hash`; link/athlete/expires; check-in athlete/kind/visibility |
| **FKs** | `no action` to links, athletes, users |
| **Destructive ops** | **None** (`IF NOT EXISTS` friendly) |
| **Data backfills** | **None** |
| **Locking risk** | Low–moderate: enum `ADD VALUE` takes short locks; cannot run inside a transaction block on older Postgres in some cases — Drizzle statement splits mitigate |
| **Rollback** | Drop three tables + `authorized_domains` column; **do not** remove enum values on Postgres (not practical) — prefer backup restore |
| **App compatibility** | Schema includes invite_* audit actions + invitation tables. Runtime support-team UI still may use `.data/support-team` until DB store is wired — migrate is still required for durability design |

### 1.3 `0017_privacy_consent_and_dsar`

| Field | Detail |
|-------|--------|
| **Purpose** | Phase 12 durable consent ledger + DSAR **queue** (no auto-delete) |
| **Enums** | `consent_source`, `age_gate_value`, `dsar_request_type`, `dsar_request_status` |
| **Tables** | `consent_records`, `data_subject_requests` |
| **Indexes** | session/athlete/created_at; DSAR status/created_at |
| **FKs** | **None** (intentional — anonymous `session_id` / soft `athlete_ref` before ownership bind) |
| **Defaults** | `received` DSAR status; boolean youth/guardian defaults |
| **Destructive ops** | **None** |
| **Data backfills** | **None** |
| **Locking risk** | Low |
| **Rollback** | `DROP TABLE` + enums on disposable; backup restore on production. File store `.data/privacy` may still hold copies |
| **App compatibility** | Matches `src/db/schema/privacy.ts` |

---

## 2. Journal / schema consistency

| Check | Result |
|-------|--------|
| `meta/_journal.json` entries 15–17 | Present, ordered |
| SQL files on disk | Present; no orphan SQL vs journal |
| Schema exports in `src/db/schema/index.ts` | `./athlete-graph`, `./privacy` |
| Static script | `npx tsx scripts/validate-migrations-0015-0017.ts` → **ok=38 warn=1 fail=0** |

### Drift notes (non-blocking)

1. **Snapshots:** Only `0000_snapshot.json`. Hand-authored later migrations are journaled but `drizzle-kit generate` cannot reconstruct intermediate snapshots. Prefer applying checked-in SQL files; do not regenerate/squash.
2. **Enum split:** TypeScript `graphAuditActions` lists invite_* values in one `pgEnum`. SQL creates the base enum in `0015` and adds values in `0016`. Sequential migrate matches production path; `drizzle-kit push` creates the full enum in one shot — both end states compatible.
3. **Empty-DB migrate:** Documented historical failure before progressive tags (often around `0002`). Do **not** use empty Neon + full `drizzle-kit migrate` as a green production signal.
4. **Push vs migrate catalog seed:** `drizzle-kit push` syncs schema **without** executing `0015` catalog `INSERT`s. After push-only validation, attribute counts may be `0` until SQL migrate/`0015` inserts run.

---

## 3. Disposable database status (this pass)

| Step | Result |
|------|--------|
| Documented process | `drizzle.disposable.config.ts` → `postgresql://postgres:***@127.0.0.1:55433/athlete_houze_beta_tmp` |
| Docker Desktop | Engine pipe `dockerDesktopLinuxEngine` → **500 Internal Server Error** after restart attempts |
| Port `55433` | Connection refused |
| E2E script | Authored: `scripts/validate-migrations-0015-0017-e2e.ts` (refuses non-disposable URL; ignores shell `DATABASE_URL`) |
| App/Neon | **Not touched** |

---

## 4. Data preservation (expected / pending E2E)

When Path B succeeds on disposable DB at journal `0014`:

1. Insert representative `users`/`athletes` + `recruiting_board_sessions` (+ targets/drafts/weekly tasks if present).
2. Apply only `0015.sql` → `0016.sql` → `0017.sql`.
3. Assert athlete + session rows **byte-identical** on key columns.
4. Assert no writes to `athlete_profiles` / legacy snapshot tables from these migrations.

**This pass:** Pending Docker. Static SQL review shows **no** `ALTER`/`UPDATE`/`DELETE` on recruiting-board or core athlete tables.

---

## 5. New durability checks (pending E2E)

After `0015`–`0017` on disposable:

- One observation per catalog attribute domain sample  
- Barriers/goals optional row  
- Evidence + audit with visibility scopes  
- Stakeholder link + invitation lifecycle columns (`token_hash`, `expires_at`, statuses)  
- Consent + DSAR insert/select  
- Confirm eight `athlete_graph_domain` enum labels  

Covered by `validate-migrations-0015-0017-e2e.ts` when DB is up.

---

## 6. Rollback strategy (validated against docs — not executed)

| Layer | Supported? | Procedure |
|-------|------------|-----------|
| Application | **Yes** | `git revert` feature commits; env kill switches (`FOOTBALL_BETA_ROLLBACK.md`) |
| Database forward-fix | **Preferred** | Leave additive tables; stop writers; redeploy older app that ignores missing progressive UI |
| Database destructive rollback | **Disposable/pilot only** | `ATHLETE_GRAPH_ROLLBACK.md` drops for `0015`; drop `0016`/`0017` tables; **enum value removal unsupported** → backup restore for production |
| Backup restore | **Required before prod migrate** | Neon snapshot/branch or `pg_dump`/`pg_restore` (`OPERATIONS_RUNBOOK` §3) |

**Do not** run destructive rollback SQL against production in this pass (not run).

---

## 7. Automated checks (this session)

| Command | Result |
|---------|--------|
| `npm run migrate:validate:static` | **Pass** (38 ok / 1 warn / 0 fail) |
| `npm run migrate:validate:e2e` | **Not run** — Docker disposable DB unavailable |
| `npm run typecheck` | **Pass** |
| `npm run lint` | **Pass** (3 pre-existing unused-var warnings) |
| `npm test` | **Pass with known Windows `.data` flakes** — 756 pass / 2 fail `ENOTEMPTY`; serial retry of failing file **Pass** |
| `npm run test:recruiting-engine` | **Pass** |
| `npm run build` | **Pass** |

---

## 8. Corrections

**None required** to migration SQL or journal based on this inspection. Deliverables: this report, production migration plan, static + E2E scripts, tracked `drizzle.disposable.config.ts`.

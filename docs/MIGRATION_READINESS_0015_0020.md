# Migration readiness — `0015` through `0020`

**Prepared:** 2026-08-06
**Application baseline:** `fb1907d` and later on `feat/mvp-static-shell`
**Production journal head:** `0014_recruiting_board_external_engine`
**Status:** Analysis only. **No migration has been applied to any database in this pass.**

Companion documents: [`FOOTBALL_BETA_PRODUCTION_MIGRATION_PLAN.md`](./FOOTBALL_BETA_PRODUCTION_MIGRATION_PLAN.md),
[`MIGRATIONS_0015_0017_VALIDATION.md`](./MIGRATIONS_0015_0017_VALIDATION.md),
[`ATHLETE_GRAPH_ROLLBACK.md`](./ATHLETE_GRAPH_ROLLBACK.md),
[`FOOTBALL_BETA_ROLLBACK.md`](./FOOTBALL_BETA_ROLLBACK.md).

---

## 1. Verified current state

`npx tsx scripts/inspect-migration-state.ts` (read-only) against the
operator-classified production database:

- Applied Drizzle migrations: **15**
- Sample tables from `0015`, `0016`, `0017`, `0018`, `0019`: **all MISSING**
- All five `0020_intelligence_spine` tables: **MISSING**

This satisfies precondition 1 of the production migration plan: the journal is at
`0014` only, with **no partial `0015+` state** to reconcile.

---

## 2. Static safety analysis

Counted directly from the migration SQL:

| Migration | Tables | Indexes | Enums | `ADD COLUMN` | `DROP` | `TRUNCATE`/`DELETE` | Data `UPDATE` |
|-----------|--------|---------|-------|--------------|--------|---------------------|---------------|
| `0015` | 12 | 38 | 13 `CREATE TYPE` | 0 | 0 | 0 | 0 |
| `0016` | 3 | 8 | 5 `ALTER TYPE ADD VALUE` | 1 | 0 | 0 | 0 |
| `0017` | 2 | 5 | 4 `CREATE TYPE` | 0 | 0 | 0 | 0 |
| `0018` | 3 | 10 | 5 `CREATE TYPE` | 2 | 0 | 0 | 0 |
| `0019` | 4 | 11 | 0 | 0 | 0 | 0 | 0 |
| `0020` | 6 | 16 | 0 | 0 | 0 | 0 | 0 |

**Every migration is additive.** Across all six there are zero `DROP`, zero
`TRUNCATE`/`DELETE FROM`, and zero data-modifying `UPDATE ... SET` statements. The
apparent `UPDATE` matches in `0015`/`0016`/`0018` are all `ON UPDATE` clauses in foreign
key definitions.

The only two `INSERT` statements are in `0015`, and both target tables that same
migration creates (`athlete_graph_attribute_definitions` catalog seed and one
`athlete_graph_audit_events` row). **No existing row is read, changed, or deleted.**

### Added columns

| Migration | Column | Nullability | Rewrite risk |
|-----------|--------|-------------|--------------|
| `0016` | `athlete_stakeholder_links.authorized_domains jsonb` | `NOT NULL DEFAULT '[]'` | None — constant default is metadata-only on PG 11+ |
| `0018` | `users.clerk_subject text` | nullable | None |
| `0018` | `users.account_status` | `NOT NULL DEFAULT 'active'` | None — constant default |

All three use `ADD COLUMN IF NOT EXISTS`.

---

## 3. Per-migration detail

### `0015_athlete_graph_progressive`
Durable Athlete Graph: attribute catalogue, evidence, observations, domain goals and
barriers, action bindings, assessment links, trends, stakeholder links, enrichment
requests, engagement evidence, graph audit. Creates 13 enums.

FKs reference `athletes`, `users`, `guardians`, `performance_assessments`,
`athlete_assessment_reports`, `passport_proof_cards`, `autopilot_actions` — all present
at `0014`.

**Highest-risk migration of the six**, for one reason: it is the only one that uses bare
`CREATE TABLE` / `CREATE INDEX` / `CREATE TYPE` with **no `IF NOT EXISTS` and no
`DO $$ ... EXCEPTION WHEN duplicate_object`** guards (0 guard blocks). It is therefore
**not idempotent** — a re-run against a partially applied schema fails. Drizzle runs each
migration in a transaction, so a mid-flight failure should roll back cleanly; verify the
journal and object list before any retry rather than assuming.

### `0016_support_team_collaboration`
Stakeholder invitations, support check-in requests and check-ins, plus
`authorized_domains`. Fully guarded with `IF NOT EXISTS`.

**Note the five `ALTER TYPE "graph_audit_action" ADD VALUE IF NOT EXISTS`.** These are
idempotent but **not reversible** — an enum value cannot be dropped. On PostgreSQL 12+
they may run inside a transaction provided the new value is not used in that same
transaction. Depends on `0015` having created the enum.

### `0017_privacy_consent_and_dsar`
`consent_records` and `data_subject_requests` plus 4 enums. Fully guarded. **No foreign
keys at all**, so it is independent of the others and the lowest-risk migration.

### `0018_authenticated_athlete_ownership`
`athlete_user_relationships`, `anonymous_athlete_claims`, `ownership_audit_events`; adds
`users.clerk_subject` and `users.account_status`. Fully guarded.

**This is the migration that unblocks authenticated dashboards.** Until it lands,
`users.clerk_subject` does not exist and every ownership lookup fails.

### `0019_recruiting_message_studio`
`recruiting_messages`, `recruiting_message_versions`, `recruiting_message_ai_audits`.
Fully guarded. Depends on `recruiting_board_sessions` (present at `0014`).

### `0020_intelligence_spine`
`athlete_external_identities`, `app_reports`, `intelligence_briefs`,
`app_report_audit_events`, `intelligence_snapshots`. Fully guarded, including
`DO $$ ... EXCEPTION WHEN duplicate_object` around each constraint. Creates the unique
indexes that enforce ingest idempotency and one-external-identity-per-source.

---

## 4. Lock and runtime risk

Low. All work is `CREATE`, and index creation on empty new tables is instant. The only
statements touching a pre-existing table are the three `ADD COLUMN`s, each with a
constant default, so no table rewrite occurs. Expect brief `ACCESS EXCLUSIVE` locks on
`users` and `athlete_stakeholder_links` measured in milliseconds.

`0015` is the longest simply by volume (12 tables, 38 indexes, 13 enums).

---

## 5. Application sequencing

The application at `fb1907d`+ already expects `0015`-`0020`. Migrating **forward only**
is backward compatible: the new tables are additive and no currently deployed code path
writes to them in a way that would break at `0014`.

Required order is strictly `0015 → 0016 → 0017 → 0018 → 0019 → 0020`. `0016` depends on
enums and tables from `0015`; `0020` depends on `athletes` and `users`.

**Recommended sequence relative to configuration:**

1. Apply migrations `0015`-`0020`.
2. Then configure Clerk on the Worker.
3. Then deploy.

The migration plan's ordering and the human action list currently put Clerk configuration
first. That window — Clerk live, schema at `0014` — is now handled: missing tables and
columns resolve to a controlled `SchemaNotReadyError` (`503`, `Retry-After: 300`) instead
of an uncontrolled 500 on every protected request
(`src/lib/db/schema-readiness.ts`). It is still preferable to migrate first.

---

## 6. Fail-closed verification while migrations are absent

| Scenario | Behavior | Evidence |
|----------|----------|----------|
| Clerk unset (current production) | Protected pages redirect to `/sign-in`; no data | `identity.test.ts` |
| Clerk set, schema at `0014` | Ownership lookup raises `SchemaNotReadyError`; APIs return `503` with no body data; pages render the dashboard error boundary with a retry action | `schema-readiness.test.ts` |
| Ingest without `0020` | `POST /api/app-reports` returns `401` before touching the database; audit write failure cannot change the status | `app-reports/route.test.ts` |
| Intelligence assemble without `0020` | `safeAssemble` catches and renders a controlled "could not load" state | `dashboard/intelligence/page.tsx` |

No scenario exposes athlete data, and none produces an uncontrolled 500 loop.

---

## 7. Backup and verification commands

**Pre-migration capture** (run by an authorized operator; do not print the URL):

```powershell
# Preferred: Neon branch from current primary HEAD
# Fallback: logical dump
pg_dump "$env:DATABASE_URL" --format=custom --file="athlete-houze-pre-0015.dump"
```

**Apply** (only after approval):

```powershell
npx drizzle-kit migrate
```

**Post-migration verification** (read-only):

```powershell
npx tsx scripts/inspect-migration-state.ts
```

Expect every Intelligence Spine table and unique index `PRESENT`, plus:

```sql
SELECT count(*) FROM athlete_graph_attribute_definitions;  -- expect 16
SELECT count(*) FROM drizzle.__drizzle_migrations;         -- expect 15 + applied count
SELECT to_regclass('public.athlete_user_relationships');   -- non-null
SELECT column_name FROM information_schema.columns
  WHERE table_name = 'users' AND column_name IN ('clerk_subject','account_status');
```

---

## 8. Rollback / forward-fix

**Forward-fix is the default.** The tables are additive, so an application rollback needs
no schema change — an older build simply does not write to them.

| Strategy | When |
|----------|------|
| Forward-fix | Default. Leave tables, revert the Worker to the prior version |
| Neon branch restore | Migration interrupted mid-flight, or unexpected lock contention |
| DDL drop scripts | Disposable/preview only — see `ATHLETE_GRAPH_ROLLBACK.md` |

Enum values added by `0016` cannot be dropped. Any restore-based rollback must go back to
the pre-migration branch or dump rather than attempting a reverse migration.

---

## 9. Backfill and human review

**No backfill is required.** All six migrations create empty structures.

One item does need human judgment, but **after** migration, not during: `0018` introduces
`athlete_user_relationships`, and existing athlete rows created before authenticated
ownership have no relationship record. Mapping those to Clerk users is an ownership
decision that must not be automated — in particular, names must never be used to merge
identities. Until an athlete is mapped, ownership guards deny access, which is the correct
fail-closed default.

---

## 10. Disposable-database rehearsal

Not performed in this pass. `drizzle.disposable.config.ts` targets
`127.0.0.1:55433`, which requires the documented Docker Postgres container; no authorized
disposable or staging instance was running in this environment. The documented rehearsal
path is in `FOOTBALL_BETA_PRODUCTION_MIGRATION_PLAN.md` §4 and remains the recommended
step before the primary apply.

No destructive command was pointed at any database during this analysis. The only
database access was the read-only inspection in §1.

---

## 11. Approval checkpoint

> **Founder approval required to back up production and apply migrations 0015–0020.**

This checkpoint has **not** been crossed. Nothing in this pass modified any database.

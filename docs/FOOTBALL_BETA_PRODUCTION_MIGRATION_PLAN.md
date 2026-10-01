# Football Beta — Production Migration Plan (`0015`–`0018`)

**Status:** Prepared — **not authorized to apply on production until disposable E2E is green and founder/ops sign-off**  
**Companion:** [`MIGRATIONS_0015_0017_VALIDATION.md`](./MIGRATIONS_0015_0017_VALIDATION.md), [`FOOTBALL_BETA_OPERATIONS_RUNBOOK.md`](./FOOTBALL_BETA_OPERATIONS_RUNBOOK.md), [`FOOTBALL_BETA_ROLLBACK.md`](./FOOTBALL_BETA_ROLLBACK.md), [`ATHLETE_GRAPH_ROLLBACK.md`](./ATHLETE_GRAPH_ROLLBACK.md), [`FOOTBALL_BETA_PREVIEW_DATABASE.md`](./FOOTBALL_BETA_PREVIEW_DATABASE.md)  
**Scope:** Additive apply of:

1. `0015_athlete_graph_progressive`
2. `0016_support_team_collaboration`
3. `0017_privacy_consent_and_dsar`
4. `0018_authenticated_athlete_ownership` (Clerk subject mapping, relationships, hashed anonymous claims, ownership audit)

**Out of scope:** Worker deploy, DNS, auth provider install, contact-engine changes, demo seed on production.

---

## Preview rehearsal status (non-production)

| Item | Status |
|------|--------|
| Preview DB journal head | `0018_authenticated_athlete_ownership` (verified candidate `97271b8`) |
| Preview apply path | Base through `0017` via documented preview-only schema prepare; `0018` additive SQL only |
| Restore branch | `pre-ownership-migration-97271b8` on preview Neon project only |
| Production database | **Untouched** |
| Empty-DB full-journal migrate | Still fails at historical `0003` — **production blocker** |
| Next preview step | Deploy application SHA `97271b8` to preview Worker |

---

## 1. Preconditions (hard stop if unmet)

| # | Precondition |
|---|--------------|
| 1 | Production-like DB journal confirmed at **`0014_recruiting_board_external_engine` only** (no partial `0015+`) before starting the `0015`–`0018` chain |
| 2 | Backup or Neon branch/snapshot taken **immediately before** migrate |
| 3 | Disposable E2E recorded: Path A (`push`) **and** Path B (`0014` → `0017` SQL) green — see validation report; plus disposable validation of `0018` |
| 4 | Writers understood: brief lock window acceptable; optional feature freeze |
| 5 | `drizzle.config.ts` will inject `.env.local` — **never** point accidental migrate at prod while validating; use `drizzle.disposable.config.ts` for local QA only |
| 6 | No `ALLOW_DEMO_GRAPH_SEED=1` / `npm run db:seed` / recruiting board dev-seed on the production primary |
| 7 | Legal/AuthN gaps acknowledged: migrate enables **storage**, not end-user legal compliance |
| 8 | Do **not** use empty-DB full-journal migrate on production (fails at `0003`) |

---

## 2. What the cut delivers

| Migration | Product capability unlocked |
|-----------|----------------------------|
| `0015` | Durable Athlete Graph tables + attribute catalog + audit |
| `0016` | Stakeholder invitations, check-ins, `authorized_domains` |
| `0017` | Durable consent records + DSAR request queue |
| `0018` | Clerk subject → internal user; athlete relationships; hashed single-use anonymous claims; ownership audit |

Existing recruiting board / passport / autopilot tables are **unchanged** aside from additive ownership linkage on sessions.

---

## 3. Recommended apply sequence (production / shared pilot)

### 3.1 Prefer Neon branch rehearsal (if Neon-hosted)

1. Create branch from current primary HEAD (journal `0014`).
2. Point a one-off migrate env at the **branch** URL only.
3. Apply pending migrations (below).
4. Smoke graph/support/privacy read-write with **synthetic** disposable athlete rows only.
5. Promote or replay identical SQL on primary after backup.

### 3.2 Primary apply (when authorized)

```powershell
# 0) Confirm target (redact in tickets)
# SELECT * FROM drizzle.__drizzle_migrations ORDER BY id;
# Expect last tag equivalent to 0014 only.

# 1) Backup
pg_dump "$DATABASE_URL" --format=custom --file="athlete-houze-pre-0015.dump"

# 2) Freeze optional mutation flags (Worker secrets) if public
# ENABLE_DEMO_MUTATIONS=false etc.

# 3) Migrate — verify URL is the intended primary BEFORE running
# Prefer explicit URL for the migrate process; do not run disposable config against prod.
npx drizzle-kit migrate
# Or apply the three SQL files in order via DBA-controlled psql if drizzle-kit is rejected.

# 4) Verify
# - journal contains 0015, 0016, 0017, 0018
# - select count(*) from athlete_graph_attribute_definitions;  -- expect 16
# - \d athlete_stakeholder_invitations
# - \d consent_records
# - \d athlete_user_relationships
# - \d anonymous_athlete_claims
# - users.clerk_subject unique partial index present
```

### 3.3 Post-migrate application smoke (no fictional prod seed)

- `/api/healthz` ok / dbReachable  
- Athlete dashboard loads without progressive-table crashes (empty OK)  
- Privacy request path writes DSAR queue row  
- Support-team invite path: if still file-backed, confirm no regression; plan DB bind in a later additive prompt  

---

## 4. Validation commands (local disposable only)

Config: `drizzle.disposable.config.ts` → `127.0.0.1:55433` / `athlete_houze_beta_tmp`.

```powershell
docker run -d --name athlete-houze-beta-migrate-tmp `
  -e POSTGRES_PASSWORD=postgres `
  -e POSTGRES_DB=athlete_houze_beta_tmp `
  -p 55433:5432 postgres:16

npx tsx scripts/validate-migrations-0015-0017.ts
npx drizzle-kit push --force --config=drizzle.disposable.config.ts
npx tsx scripts/validate-migrations-0015-0017-e2e.ts
```

**Never** set disposable config URL to Neon/production.

---

## 5. Forward-fix vs rollback

| Strategy | When |
|----------|------|
| **Forward-fix (default)** | Leave `0015`–`0017` tables; revert Worker/app commit; progressive writers off |
| **Backup restore** | Corrupt migrate mid-flight or unexpected lock/deadlock |
| **DDL drop scripts** | Disposable/pilot only (`ATHLETE_GRAPH_ROLLBACK.md` + drop `0016`/`0017` tables). Enum `ADD VALUE` is not practically reversible |

Application rollback does **not** require dropping enums if the older build simply does not insert into progressive tables.

---

## 6. Explicit non-actions

- Do not squash or rewrite applied migration history  
- Do not reset shared databases  
- Do not seed fictional athletes into production  
- Do not deploy Workers as part of this migration plan alone  
- Do not treat empty-DB full-journal migrate success as a requirement (known historical failure)

---

## 7. Sign-off checklist

| Role | Check |
|------|-------|
| Engineering | Disposable E2E Path A + Path B attached |
| Ops | Backup ID / Neon branch name recorded |
| Founder | Authorize primary migrate window |
| Engineering | Post-migrate journal + catalog count = 16 |
| Engineering | Smoke healthz + no SSR crash |

Until all boxes are checked: **production migrate remains blocked.**

**Explicit reminder:** Preview success with additive `0018` does **not** authorize production apply. Historical empty-database migrate failure at `0003` remains a production blocker and must be resolved with an approved production-like path (journal at `0014` → pending tags), never by rewriting `0001`–`0017`.

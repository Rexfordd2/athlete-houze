# Development migration compatibility rehearsal

## Verified result

On 2026-10-01 the standalone rehearsal executed all **43 pinned historical SQL
files, `0000` through `0042`**, against a newly created disposable PGlite database.
The migration files and `src/db/migrations/meta/_journal.json` were not changed.
The rehearsal wrote **no Drizzle migration history**.

This is a compatibility rehearsal for a fresh development database. It does not
repair the production migrator, certify an existing deployed database, or grant
permission to apply production migrations.

The unchanged historical chain still fails at `0003_sprint4_hardening.sql`:
PostgreSQL cannot automatically cast the existing text default on
`autopilot_actions.status` into `action_status`. Dropping the status default alone
would merely expose the other four defaults affected by the same conversion.

## Narrow adaptation

The separate rehearsal adapter verifies these exact pre-migration text defaults,
drops them, executes the **unchanged** `0003` bytes, then restores equivalent
explicitly typed enum defaults. All steps share one database transaction.

| Table | Column | Preserved default | New enum type |
| --- | --- | --- | --- |
| `autopilot_actions` | `status` | `todo` | `action_status` |
| `autopilot_actions` | `priority` | `medium` | `action_priority` |
| `autopilot_actions` | `approval_status` | `draft` | `approval_status` |
| `agent_runs` | `approval_status` | `draft` | `approval_status` |
| `autopilot_plans` | `approval_status` | `draft` | `approval_status` |

No row values are coerced, renamed, deleted, or repaired by this adapter.
Unexpected types/defaults fail closed. The test harness removes only its own
synthetic fixtures after checking them, before replaying `0004` onward.
No further compatibility adapter was required for the current pinned chain.

## Reproduce locally

From the Houze repository root, install the already locked proof dependencies:

```bash
npm ci --ignore-scripts --prefix scripts/recruiting-transfer-proof
node scripts/dev-migration-rehearsal/rehearse.mjs --out /tmp/houze-migration-rehearsal.json
```

The observed successful run used Node `22.23.3`, `@electric-sql/pglite` `0.5.8`
and embedded PostgreSQL `18.3`. Use the pinned Node 22 runtime if the host's Node
24 WASM runtime is unstable. The runner does not load `.env` files, accept a
database URL, connect to a socket, accept a data directory, or reuse a database.
It creates a private temporary directory and a fixed database named
`athlete_houze_transfer_dev`, then removes that directory on close.

Inherited database connection variables and production, preview, staging, or
other non-development environment markers are rejected before constructing the
database. Run from a development shell without those connection variables;
never reinterpret a hosted database as local to satisfy a guard.

For an additive integration fixture, an existing local proof may import:

```js
import { createRehearsedDatabase } from './scripts/dev-migration-rehearsal/rehearse.mjs';
const { db, evidence } = await createRehearsedDatabase();
try {
  // Run synthetic application checks against this fresh complete schema.
  // Keep evidence.adaptations and the platform limitations in the final report.
} finally {
  await db.close();
}
```

The function takes no existing database or connection arguments. It returns a
fresh fixture after all rehearsal checks pass, with its synthetic test users
removed. It is not an application startup migration hook.

The paired transfer harness now provides an opt-in full-schema mode:

```bash
node scripts/recruiting-transfer-proof/run.mjs \
  --houze-root /absolute/path/to/athlete-houze \
  --nil-root /absolute/path/to/nil-roster \
  --houze-full-rehearsal \
  --out /tmp/full-schema-transfer-evidence
```

That mode uses this factory instead of the older selected migration subset and
retains the explicit adaptation in its output. The 2026-10-01 run passed all
**22 paired HTTP/application/SQL check groups** on the reconstructed complete
schema. Its evidence is
`docs/recruiting-transfer/evidence/full-schema-20261001/DATABASE_HTTP_EVIDENCE.json`.
The default subset mode remains available; results from it must not be relabeled
as a full-schema run. Every invocation creates a new database. Repeated success
is fresh reconstruction, not idempotent migration of an existing database.

## Evidence and limits

`scripts/dev-migration-rehearsal/evidence.json` records the engine version, ten
check groups, applied SQL filenames, the explicit adapter, migration/journal
SHA-256 hashes, runner SHA-256, final public tables, and the expected `bound_ack`
JSONB column. `migration-hashes.json` is a reviewed source manifest, not a
database migration journal. A source mismatch stops execution; the runner never
updates that manifest automatically.

Checks include the reproduced unadapted failure; transactional schema/default
rollback; preservation and rollback of invalid values in each of the six enum
columns; preservation of existing valid action values; new-row defaults on all
three affected tables; and complete ordered replay of all 43 files.

Remaining release gates:

- Native PostgreSQL login/role behavior and real multi-session concurrency.
- Deployed migration state, production data compatibility, and operational
  backup/restore. A populated production database was not read or modified.
- Real Clerk/Supabase authentication and account pairing.
- An explicitly reviewed production migration strategy. This rehearsal does
  not make the existing unmodified production migration runner pass.

The generated schema is suitable for an additional local transfer proof; a
successful schema replay alone is not evidence that the browser journey, the
transfer application, all-sport recruiting, or production deployment passed.

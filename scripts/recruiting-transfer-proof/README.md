# Local recruiting transfer proof

This harness exercises the recovered Houze sender against NIL Roster's actual Vite HTTP route and its SQL transaction function. It changes only temporary, local synthetic databases. It neither reads deployment credentials nor contacts hosted databases.

## Run

Use Node.js 22 (verified with 22.23.3). One Node 24.19.0 run terminated inside V8 WebAssembly JIT cleanup; a retry passed, but Node 22 is the verified runtime for this package. No test timeout or application guard was relaxed.

Install this harness's locked dependencies and NIL Roster's application dependencies:

```sh
npm ci
npm ci --prefix /absolute/path/to/nil-roster
node run.mjs --houze-root /absolute/path/to/athlete-houze --nil-root /absolute/path/to/nil-roster --out ./evidence
```

Use recovered development repositories with their paired repairs. The two root arguments are required. The launcher uses a fresh child environment and generates a temporary TypeScript alias configuration pointing at the selected Houze source. The HTTP server and database socket run within the same process tree so loopback remains local even in isolated execution environments.

`DATABASE_HTTP_EVIDENCE.json` records results, limitations, source hashes, and the applied SQL files. `nil-vite.log` records the development server output. No HMAC secret is saved. Redirect launcher output to a log if desired. Exit zero means every assertion finished successfully, including shutdown.

## What is verified

- Actual sender outbox SQL, signed HTTP delivery, NIL Vite route, private SQL function, committed receiver acknowledgement and Houze summary persistence.
- Identical retries, lost acknowledgement recovery, conflicting event/idempotency keys, cross-account collisions, stale/equal/higher revisions and stable NIL record identity.
- Outbox-row snapshot replay preserving a newer NIL row.
- Actual Houze application decision/outbox atomic transaction, private explanation projection, persisted Graph owner-summary loader and pairing/disconnect functions. Authentication access objects in these application-service tests are synthetic, not live Clerk sessions.
- Bound account mapping, missing/revoked/mismatched mapping rejection and existing unbound rows staying unassigned.
- Signed raw bytes, unknown fields, payload limits, database grants and authenticated owner-only RLS.
- Every NIL application SQL migration runs unchanged, with a repeat application of the new hardening migration.

## Important limits

The engine is official PGlite 0.5.8, PostgreSQL 18.3 compiled to WebAssembly, with the official socket adapter. It executes real PostgreSQL SQL, roles, policies and functions. It is a single-connection engine. Concurrent HTTP requests are serialized by the adapter; **native PostgreSQL multi-session transaction concurrency is not proven**.

The socket adapter does not authenticate its connection username. The harness explicitly sets the actual database role to `nil_recruiting_receiver` before the HTTP application phase and resets it only for serial fixture administration. **Database login authentication is not proven.** Production code receives the same restricted role name in its loopback-only development URL; no production guard is widened.

Supabase's platform objects (`auth.users`, `auth.uid()` and the `anon`, `authenticated`, `service_role` roles) are synthetic fixtures. Application tables come from the unmodified NIL migrations. These executions are not a Supabase CLI migration-journal rehearsal or hosted authentication test.

Houze uses unchanged migration files 0000, 0013, 0020, 0021, 0033 and 0039–0042 as an explicitly selected prerequisite fixture. An attempted full fresh-history replay stopped at historical migration 0003: the `status` default cannot be cast automatically to `action_status`. No historical migration was changed, and full migration-history compatibility remains a separate release gate. The rollback assertion restores an outbox row, not a whole database backup. The football browser journey, real Clerk-to-Supabase account binding, preview/production deployment and outbound messages are outside this harness.

Native PostgreSQL/Supabase checks remain a separate release gate. The fallback exists because this execution environment maps only UID 0 and cannot launch native PostgreSQL under its required non-root user.

## Additional prepared verification

### Complete Houze schema compatibility rehearsal

Add `--houze-full-rehearsal` to the existing `run.mjs` command to build a fresh
fixed-name embedded Houze database from all 43 pinned SQL files. The runner
reproduces the historical 0003 default-cast failure, tests invalid-value rollback,
and applies an explicit transactional default drop/restore adapter around the
unchanged 0003 SQL. It then runs the same recruiting proof against that schema.

The evidence labels this mode and records every migration hash plus the adapter.
No migration journal is fabricated. This option refuses native database mode;
it is not a production migrator or proof of a deployed database upgrade. The
default command retains the earlier explicit prerequisite subset. See
`docs/recruiting-transfer/MIGRATION_REHEARSAL.md` for standalone execution and
the current acceptance boundaries.

`workspace-sql.mjs <nil-root> <evidence-dir>` checks account-owned target CRUD, retained legacy targets, explicit imports, outreach draft optimistic revisions, account switches and RLS using the same migration chain.

`provider-fixture.mjs` exports `createProviderFixture(nilRoot)` for browser verification. Its synthetic authentication endpoint maps local test bearer tokens to test accounts. All supported REST/RPC operations execute real SQL under the appropriate PostgreSQL role and JWT-subject fixture. It is not the real Supabase Auth or PostgREST implementation. The returned `snapshot()` provides database evidence without mocking CRUD responses.

`native-postgres-ci.yml` is a prepared manual GitHub Actions workflow. It is not executed by this package. Place it in `.github/workflows/` only after review. It requires exact reviewed Houze and NIL commits available on GitHub and a read-only cross-repository token stored as `RECRUITING_REHEARSAL_REPOSITORY_TOKEN`. Its matrix jobs receive separate fresh PostgreSQL service containers. No existing hosted database is used.

For an independently provisioned fresh local native PostgreSQL instance, set `RECRUITING_NATIVE_ADMIN_URL` to its loopback `postgres` administrator database URL and set `RECRUITING_NATIVE_ASSERTION=disposable_empty_instance`, then run the same proof commands. The runner refuses hosted targets, unexpected database names and existing proof databases. It creates the named development databases and enables a generated restricted receiver login solely within that disposable instance. Independent receiver connections verify native concurrent commits. Native execution is an outstanding check until actual evidence records that mode.

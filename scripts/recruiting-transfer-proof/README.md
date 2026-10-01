# Local recruiting transfer proof

This harness exercises the recovered Houze sender against NIL Roster's actual Vite HTTP route and its SQL transaction function. It changes only temporary, local synthetic databases. It neither reads deployment credentials nor contacts hosted databases.

## Run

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
- Bound account mapping, missing/revoked/mismatched mapping rejection and existing unbound rows staying unassigned.
- Signed raw bytes, unknown fields, payload limits, database grants and authenticated owner-only RLS.
- Every NIL application SQL migration runs unchanged, with a repeat application of the new hardening migration.

## Important limits

The engine is official PGlite 0.5.8, PostgreSQL 18.3 compiled to WebAssembly, with the official socket adapter. It executes real PostgreSQL SQL, roles, policies and functions. It is a single-connection engine. Concurrent HTTP requests are serialized by the adapter; **native PostgreSQL multi-session transaction concurrency is not proven**.

The socket adapter does not authenticate its connection username. The harness explicitly sets the actual database role to `nil_recruiting_receiver` before the HTTP application phase and resets it only for serial fixture administration. **Database login authentication is not proven.** Production code receives the same restricted role name in its loopback-only development URL; no production guard is widened.

Supabase's platform objects (`auth.users`, `auth.uid()` and the `anon`, `authenticated`, `service_role` roles) are synthetic fixtures. Application tables come from the unmodified NIL migrations. These executions are not a Supabase CLI migration-journal rehearsal or hosted authentication test.

Houze uses a minimal `athletes(id)` prerequisite and its unchanged migration 0039. Its entire historical migration chain is not exercised. The rollback assertion restores an outbox row, not a whole database backup. The football browser journey, real Clerk-to-Supabase account binding, preview/production deployment and outbound messages are outside this harness.

Native PostgreSQL/Supabase checks remain a separate release gate. The fallback exists because this execution environment maps only UID 0 and cannot launch native PostgreSQL under its required non-root user.

# Recruiting transfer release candidate

## Real authentication gate — 2026-10-02

Release decision: **not ready.** Clerk development sign-in completed. Authenticated athlete resolution, Supabase Auth, pairing, and the rest of the browser journey did not.

The native proof was not repeated. Evidence in `docs/recruiting-transfer/evidence/native-20261002/` stays as recorded on `1896f0da4347ddc5b820085bba0e434de7469354`. Proof commit `68505187da2cd653065ba717fe86087255f6eaa1` and report commit `f239b3360443b4e92e723452f715338dfccf5592` are unchanged ancestors.

### Source under test

| Repository | Branch | SHA executed |
| --- | --- | --- |
| Athlete Houze | `recovery/migration-rehearsal-20261001` | `1896f0da4347ddc5b820085bba0e434de7469354` |
| NIL Roster | `recovery/nil-workflow-candidate` | `e6ca6ebf0c781a1653101bd049813c138be85f8d` |

Node `v22.11.0`. No production database, live Clerk key, or hosted Supabase project was loaded. Desktop `.env.local` remains `clerk-live` plus `neon-remote` and was not used. The rehearsal Houze `.env.local` received only `pk_test` / `sk_test` values and `APP_ENV=local`. It is gitignored.

### Whether the applications can use the disposable native database

They cannot complete this journey on that database.

Houze route handlers use `postgres.js` through `src/db/client.ts` on Node, and the transfer path opens its own `postgres.js` client only for loopback database `athlete_houze_transfer_dev` with no query string. That driver path already committed an application decision during the native proof. The proof helper's jsonb text-OID workaround is not required for the receiver, which binds with `postgres` `sql.json()`.

The browser journey still cannot use the proof database. Migration `0018_authenticated_athlete_ownership.sql` adds `users.clerk_subject` and `account_status`, and it is outside the native subset. Clerk resolution in `getOrCreateAuthenticatedUser` reads those columns. The full historical chain still stops at `0003` unless the PGlite rehearsal adapter runs, and that adapter does not accept a native URL.

NIL sign-in uses `@supabase/supabase-js` against GoTrue. Board and draft saves use PostgREST (`user_data` and `save_recruiting_outreach_draft`). The proof's synthetic `auth.users` fixture and PostgREST stand-in are not those clients. Pairing in `localRecruitingLinkDependencies` additionally requires a loopback Supabase URL and a separate URL whose database name is `nil_roster_transfer_dev` and whose user is `nil_recruiting_linker`. A supported local Supabase stack keeps Auth and PostgREST on database `postgres`, so it cannot satisfy that name check. Hosted Supabase is also named `postgres`, which is why the migration refuses every other name.

### Commands

```text
npx next dev -p 3000
npx vite --host 127.0.0.1 --port 5173 --strictPort
supabase start --yes
```

The first `supabase start` reported that the project was already running while `supabase_db_Monster_Collective` was exited. `supabase stop --no-backup` succeeded. A second start used temporary loopback ports `54421`–`54429` so it would not bind the already running Vanta stack on `54321`–`54327`. Those `config.toml` edits were reverted and are not part of the source under test.

The second start applied migrations through `20260930_athlete_houze_recruiting_events.sql`, then failed and stopped its containers:

```text
Applying migration 20261001181454_recruiting_receiver_account_binding.sql...
ERROR: local development database required (SQLSTATE P0001)
```

The statement is `IF current_database() <> 'nil_roster_transfer_dev'`. The CLI database name is `postgres`.

`npm run dev -- --port 3000` failed earlier because Next treated `3000` as a project directory. The working command is `npx next dev -p 3000`.

### Browser results

| Step | Result | Evidence |
| --- | --- | --- |
| Houze Clerk sign-in | PASS | `http://localhost:3000/sign-up` rendered the Clerk development form. A synthetic `+clerk_test` account completed verification with the Clerk test code. `http://localhost:3000/dashboard` showed **Sign out**. |
| Houze authenticated athlete resolution | FAIL | Server log: `[internal-user] stage=lookup sqlstate=none` and `user_provisioning_failed`. Page copy: "This page could not load." `DATABASE_URL` was unset. The Desktop Neon URL was not loaded. |
| NIL Supabase Auth sign-in | FAIL | `supabase start --yes` exit 1, `SQLSTATE P0001`. `http://127.0.0.1:5173/auth/login` showed the email-only development fallback and no password field. That fallback was not submitted. |
| Consented pairing | NOT RUN | Houze has no athlete row. NIL link dependencies stay null unless the named loopback database and loopback GoTrue are both configured. |
| Recruiting decision | NOT RUN | Blocked by athlete resolution. |
| NIL Board | NOT RUN | Blocked by Supabase Auth. |
| Saved outreach draft | NOT RUN | Blocked by Supabase Auth. |
| Refresh | NOT RUN | No saved draft. |
| Private Houze Graph summary | NOT RUN | Blocked by athlete resolution. |
| Second synthetic account isolation | NOT RUN | Blocked by athlete resolution and Supabase Auth. |
| Disconnect and reconnect | NOT RUN | No pairing was created. |

No recruiting email was sent and no profile was published. The verification step used Clerk's `+clerk_test` code path. Resend was not clicked.

### Blocker

The blocker is incompatible application code, plus missing loopback database configuration. It is not a required human sign-in: Houze development sign-in already completed.

Smallest unblock, without loading live keys or the Neon URL and without accepting database name `postgres` in the receiver migration: run GoTrue and PostgREST on one loopback database literally named `nil_roster_transfer_dev`, with the restricted linker and receiver roles, and set Houze `DATABASE_URL` to loopback `athlete_houze_transfer_dev` only after that database contains migration `0018` and the transfer tables. The Supabase CLI's default database name cannot satisfy the current migration guard.

## Native PostgreSQL gate — 2026-10-02

Release decision: **not ready for production.** Disposable native PostgreSQL login, role separation, and concurrent commits passed. Real Clerk/Supabase pairing was not run. The Houze proof used the explicit prerequisite migration subset. It is not full migration-chain verification, and it is not the earlier embedded PGlite result.

### Source pair

| Repository | Path | Branch | HEAD | Working tree at the proof |
| --- | --- | --- | --- | --- |
| Athlete Houze | `C:\Users\13109\Downloads\Recruiting-Release-Rehearsal-2026-10-01\recruiting-release-rehearsal\athlete-houze` | `recovery/migration-rehearsal-20261001` | Harness `68505187da2cd653065ba717fe86087255f6eaa1`. Prior report `f239b3360443b4e92e723452f715338dfccf5592`. | The PostgreSQL 16 proof ran on the harness commit. Parent of that commit: `e2ea6e3a16372b188579a2988cdbfee67f630c27`. |
| NIL Roster | `C:\Users\13109\Downloads\Recruiting-Release-Rehearsal-2026-10-01\recruiting-release-rehearsal\nil-roster` | `recovery/nil-workflow-candidate` | `e6ca6ebf0c781a1653101bd049813c138be85f8d` | Clean. No NIL application files changed. |

Preservation branches on the Desktop checkouts were not reset. Desktop `cursor/recruiting-transfer-candidate` at `85ce43e` was not the source under test. Two earlier Windows launcher failures, from before database checks began, stay separate from this run. This run used Node `v22.11.0` and a file URL for the TypeScript ESM loader.

### Commands and runtime

Two fresh Docker containers, image `postgres:16`, engine `PostgreSQL 16.14 (Debian 16.14-1.pgdg13+1)`. Each container started with only the `postgres` database. No production data was copied. Ports were loopback `55432` (transfer) and `55433` (workspace). `RECRUITING_NATIVE_ASSERTION=disposable_empty_instance`. The admin URL named the loopback `postgres` database and user `postgres`.

```text
node scripts/recruiting-transfer-proof/run.mjs --houze-root . --nil-root ..\nil-roster --out docs/recruiting-transfer/evidence/native-postgres-20261002
node scripts/recruiting-transfer-proof/workspace-sql.mjs ..\nil-roster docs/recruiting-transfer/evidence/native-postgres-20261002
```

`--houze-full-rehearsal` was not passed. The embedded-only guard remains in place and was not bypassed.

### Migration scope

| Database | What executed | Adapter |
| --- | --- | --- |
| `nil_roster_transfer_dev` | All 14 files in `nil-roster/supabase/migrations`, unchanged, then one idempotent replay of `20261001184021_recruiting_owned_workspace.sql` on the transfer run | None. Synthetic `auth.users`, `auth.uid()`, and the `anon` / `authenticated` / `service_role` roles are harness fixtures. |
| `athlete_houze_transfer_dev` | Prerequisite subset only: `0000_init.sql`, `0013_recruiting_board_sessions.sql`, `0020_intelligence_spine.sql`, `0021_recruiting_fitmap.sql`, `0033_athlete_source_connections.sql`, `0039_recruiting_transfer_outbox.sql`, `0040_recruiting_transfer_bound_ack.sql`, `0041_recruiting_pairing_fences.sql`, `0042_recruiting_revocation_receipts.sql` | None. Historical files were not edited. The 0003 default adapter was not used. |

Evidence mode is `explicit_prerequisite_subset`. `nativeConcurrency` is `PASS`.

### Checks

Transfer HTTP/SQL, exit 0, 24 passed, 0 failed. Started `2026-10-02T07:46:53.153Z`, completed `2026-10-02T07:48:45.304Z`. Evidence: `docs/recruiting-transfer/evidence/native-postgres-20261002/DATABASE_HTTP_EVIDENCE.json`.

Passed there: NIL Vite route, signed delivery and acknowledgement, identical retry, lost acknowledgement, event and idempotency conflicts, stale and equal revisions, outbox snapshot replay, mapping denial, restricted receiver login, incorrect receiver password, independent backend connections committing one row, Houze decision and outbox commit, joint rollback, Graph owner summary, one-use pairing, disconnect fence, and grant/RLS denial.

Workspace SQL, exit 0, 17 passed, 0 failed. Evidence: `docs/recruiting-transfer/evidence/native-postgres-20261002/WORKSPACE_SQL_EVIDENCE.json`.

Passed there: owned target and draft revisions, second-account isolation, RLS, account-switch rejection, disconnect and reconnect ordering, revocation replay, and separate linker/receiver logins. Incorrect linker credentials were rejected. Each role lacked the other function.

The same two commands were repeated on a separate disposable PostgreSQL 18.3 cluster. `initdb` created it in a temporary directory with scram-sha-256 authentication, loopback port 54329, and only the `postgres` database. It did not use the installed service data directory. Node `v22.11.0`. `--houze-full-rehearsal` was not passed.

Transfer proof exit 0, 24 passed. Engine `PostgreSQL 18.3 on x86_64-windows`. Mode `explicit_prerequisite_subset`. `nativeConcurrency` PASS. Evidence: `docs/recruiting-transfer/evidence/native-20261002/DATABASE_HTTP_EVIDENCE.json`.

Workspace SQL exit 0, 17 passed, 14 unchanged NIL migration files. Evidence: `docs/recruiting-transfer/evidence/native-20261002/WORKSPACE_SQL_EVIDENCE.json`.

On that Windows cluster, the first launch reached the acknowledgement comparison and failed because jsonb parameters were stored as JSON strings. Vite shutdown then raised `kill EPERM`. A later launch on the same cluster, after the databases were dropped and the roles remained, failed before checks with `role "anon" already exists`. The recorded PostgreSQL 18 results are from a new cluster after those two failures. The workspace checks matched the PostgreSQL 16 list, including incorrect linker credentials and separate linker and receiver permissions.

Not run:

- Houze migrations `0001`–`0012`, `0014`–`0019`, `0022`–`0032`, and `0034`–`0038` on native PostgreSQL.
- The embedded 43-file rehearsal and its 0003 adapter, on this native gate.
- Real Clerk sign-in, real Supabase Auth, and the browser journey.
- Production, preview, or hosted databases. Nothing was pushed, merged, or deployed.

An earlier attempt on a reused cluster failed with `role "anon" already exists` after the proof databases were dropped. Roles are cluster-wide. The recorded run used new containers. A jsonb parameter fix was required first: postgres.js was storing JSON strings as jsonb strings, and binding every string as text then rejected uuid columns. The recorded evidence is from after that fix.

### Identity gate

The browser attempt is recorded in "Real authentication gate — 2026-10-02" above. Houze Clerk development sign-in passed. Athlete resolution and NIL Supabase Auth failed. The rehearsal checkout previously had no `.env.local`. Example files contain placeholders, including `test@example.com` in the NIL example. The Desktop Athlete Houze `.env.local` classifies `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` as a live Clerk prefix and `DATABASE_URL` as `neon-remote`. That file was not loaded. The email-only NIL development login was not used as a pass.

Concrete next change: keep the database-name guard, and run GoTrue plus PostgREST on loopback database `nil_roster_transfer_dev` with the restricted linker and receiver roles. Point Houze `DATABASE_URL` at loopback `athlete_houze_transfer_dev` only after migration `0018` and the transfer tables exist. Do not load the Desktop live Clerk key or Neon URL. Then rerun pairing, the recruiting decision, the NIL Board, the draft, refresh, the private Graph summary, a second account, and disconnect/reconnect.

### Release proposal

No production change is proposed. The next implementation step is a native full Houze migration rehearsal that keeps historical SQL unchanged and stays outside the embedded-only flag, followed by the non-production identity journey above.

## Source handoff

This section is the state inspected for independent review. The sections below it keep the earlier proof narrative. Where they say the development HTTP server in Athlete Houze was the receiver, that describes the proof recorded in commit `c64d1652a12dbd8d240f3002e6d0088259a55c7f`, not the rerun below.

### Repositories

| Repository | Path | Branch | Base SHA | HEAD | Working tree |
| --- | --- | --- | --- | --- | --- |
| Athlete Houze candidate | `/workspace` | `cursor/nil-roster-recruiting-transfer-73d2` | `51fccdbafc093bee091e7e0925825032946bb63a` (`origin/main`) | recorded in the manifest after this handoff commit | clean after that commit |
| Athlete Houze preservation | `/tmp/preservation/athlete-houze-51fccdb` | detached HEAD | `51fccdbafc093bee091e7e0925825032946bb63a` | `51fccdbafc093bee091e7e0925825032946bb63a` | clean |
| NIL Roster candidate | `/tmp/nil-roster-candidate` | `cursor/nil-recruiting-receiver-73d2` | `2534a012806c9190fd1c7b34a9bc8fd48731fb51` (`main`) | `d9961edbd191d2a3f642cd4380b448b87e75c802` | clean |
| NIL Roster preservation | `/tmp/preservation/nil-biz-matcher-main` | `main` | `2534a012806c9190fd1c7b34a9bc8fd48731fb51` | `2534a012806c9190fd1c7b34a9bc8fd48731fb51` | clean, still tracking `origin/main` |

Neither candidate was pushed. Preservation checkouts were not modified.

### Development server for the SQL proof

The earlier successful proof, commit `c64d1652a12dbd8d240f3002e6d0088259a55c7f`, started a separate process inside Athlete Houze:

| Fact | Earlier proof |
| --- | --- |
| Startup | `startRecruitingReceiver` inside `npm run prove:recruiting-transfer` |
| Working directory | `/workspace` |
| HTTP route source | `src/lib/recruiting-transfer/http.ts` |
| Database adapter | `postgres` via `asBeginClient`, committing in `src/lib/recruiting-transfer/nil-receiver.ts` |
| Source commit | `c64d1652a12dbd8d240f3002e6d0088259a55c7f` |
| NIL application handler | No. That process was a proof handler |

The fail-closed ledger patch at that commit returned 503 and told the caller to use that isolated process. It was not an application receiver. The rerun integrates the receiver into NIL Roster and starts NIL Roster's own development server:

| Fact | Rerun |
| --- | --- |
| Startup | `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port <port> --strictPort` |
| Working directory | `/tmp/nil-roster-candidate` |
| HTTP route source | `api/integrations/athlete-houze/recruiting-events.ts`, loaded by `local-api-middleware` in `vite.config.js` |
| Database adapter | `postgres` calling `commit_athlete_houze_recruiting_event` |
| Source commit | `d9961edbd191d2a3f642cd4380b448b87e75c802` |
| NIL application handler | Yes. `npm run dev` loads this same `vite.config.js`. The route stays closed unless `NIL_ROSTER_RECRUITING_RECEIVER_MODE=development` and the database is loopback `nil_roster_transfer_dev` |

`vite.config.js` is the file Vite loads. `vite.config.ts` is the source that was compiled into it. Connect does not wait for an async middleware function, so the middleware now buffers the raw body before it loads the route. HMAC is over those bytes. A dropped acknowledgement is still only possible on a loopback socket when the client sends `x-ah-dev-drop-ack: 1`. Athlete Houze `src/lib/recruiting-transfer/http.ts` remains in the tree and was not the process this rerun started.

The rerun command was `npm run prove:recruiting-transfer`. Exit code 0. Evidence: `docs/recruiting-transfer/ROUNDTRIP_EVIDENCE.json`. Round trip, lost acknowledgement, and rollback assertions passed against the Vite route. No production database was contacted.

### Commit `85ce43e`

`85ce43e` is not an object in `/workspace`, `/tmp/preservation/athlete-houze-51fccdb`, or `/tmp/preservation/nil-biz-matcher-main`. GitHub returned no commit for that prefix on `Rexfordd2/athlete-houze` or `Rexfordd2/nil-biz-matcher`. No branch, tag, or local artifact with that prefix was found. Retained, superseded, and missing work inside that candidate cannot be listed because the source cannot be inspected. This handoff does not claim continuity with it.

What can be inspected is the preservation pair above and these Athlete Houze commits on top of `51fccdbafc093bee091e7e0925825032946bb63a`:

| Commit | What it holds |
| --- | --- |
| `b09bea839c93d5e686bf951e6990df640ac9b4fe` | Source-state report |
| `c64d1652a12dbd8d240f3002e6d0088259a55c7f` | Sender, outbox, migration 0039, and the separate proof handler |
| `20b935ef146fca0efa2b3995ed71a1093c0724fb` | SHA record for that implementation |
| This handoff commit | Proof retargeted at the NIL Vite route, ledger patch aligned with that route |

NIL Roster commits on top of `2534a012806c9190fd1c7b34a9bc8fd48731fb51`:

| Commit | What it holds |
| --- | --- |
| `575bb4e262e7acff67e728f7674ac5804c26668b` | Route, receiver module, Supabase migration function |
| `d9961edbd191d2a3f642cd4380b448b87e75c802` | Raw-body buffering in the Vite middleware Vite actually loads |

### Two migration identities

These are different migrations. Neither file was rewritten after it had been applied except for the NIL file, which had no migration journal and gained its commit function before this rerun. Athlete Houze `0039_recruiting_transfer_outbox.sql` was not edited.

| Identity | Owner | Objects | Depends on | Applied |
| --- | --- | --- | --- | --- |
| Drizzle tag `0039_recruiting_transfer_outbox`, journal idx 39 | Athlete Houze | `recruiting_transfer_outbox`, `recruiting_transfer_snapshots` | `athletes(id)` foreign key. Journal predecessor tag is `0038_unified_operating_system` | Local `athlete_houze_transfer_dev` on `127.0.0.1` only. `to_regclass('drizzle.__drizzle_migrations')` is null there. Production `prod:migrate:0038:apply` was not run. The 0039 script refuses every database other than `athlete_houze_transfer_dev` |
| `supabase/migrations/20260930_athlete_houze_recruiting_events.sql` | NIL Roster | `athlete_houze_recruiting_inbox`, `athlete_houze_recruiting_current`, function `commit_athlete_houze_recruiting_event` | No Houze table. The stale-revision guard is inside the function | Local `nil_roster_transfer_dev` on `127.0.0.1` only, applied by the proof script. `supabase_migrations.schema_migrations` is absent. `scripts/supabase-migrate.mjs` was not run. Production Supabase was not contacted |

NIL Roster has no migration numbered 0039. Prisma in that repository points at SQLite and is not the receiver store.

### Pending tests and the passing count

Default discovery is unchanged: `vitest.config.ts` includes `src/**/*.test.ts` and `services/recruiting-engine/tests/**/*.test.ts`, environment `node`, `testTimeout` 30000. The earlier count moved from 2554 passed to 2564 passed because this candidate added 10 tests under those globs, not because the include list changed.

| File | Tests added |
| --- | --- |
| `src/lib/recruiting-transfer/contract.test.ts` | 3 |
| `src/lib/recruiting-transfer/parity.test.ts` | 1 |
| `src/lib/deployment/migration-0039.test.ts` | 6 |

The intermediate run, after those tests existed and before the migration-head expectation was updated, was 2563 passed and 1 failed. The failure was `src/lib/college-universe/college-universe-surface.test.ts` expecting head `0038_unified_operating_system`. Updating that expectation to `0039_recruiting_transfer_outbox` made the same test pass. 2554 + 10 = 2564. Pending stayed 7 throughout. No `onTaskUpdate` timeout was present.

The seven pending tests on default Linux `npx vitest run`:

| File | Test | Reason | Release relevance |
| --- | --- | --- | --- |
| `services/recruiting-engine/tests/service.test.ts` | completes one job against the existing football contact engine | `it.skipIf(process.env.RECRUITING_ENGINE_INTEGRATION !== "1")` | Live football-contact-engine job. Not part of this transfer. Not run |
| `src/lib/auth/preview-claim-neon.integration.test.ts` | atomically consumes a concurrent claim without Drizzle transactions | `describe.skipIf` unless `PREVIEW_DATABASE_ASSERTION=confirmed_non_production` and `DATABASE_URL` is set, and the test requires the Neon HTTP driver | Preview claim path. Not part of this transfer. Not run |
| `src/lib/passport/legacy-share.integration.test.ts` | legacy approved/shareable cards with no scope stay out of public HTML | `describe.skipIf` unless the preview database assertion accepts `DATABASE_URL` and the host is not the production fingerprint | Passport share boundary. Not part of this transfer. Executed separately against `athlete_houze_schema_dev` and passed |
| same file | invalid review scopes authorize no coach-visible proof | same skip | same separate run, passed |
| same file | establishes rejected, private, excluded, unlinked, and post-approval rows then keeps them out of HTML | same skip | same separate run, passed |
| same file | honors withdrawal after prior publication and recovers only via explicit re-review | same skip | same separate run, passed |
| same file | refuses new share links until a valid review scope exists | same skip | same separate run, passed |

An eighth conditional test, `src/lib/deployment/local-preview-settings.test.ts` "refuses a symlink instead of copying settings from outside the checkout", is `it.skipIf(process.platform === "win32")`. It ran on this Linux host and is not one of the seven pending tests.

Final Athlete Houze command: `npx vitest run`. Exit code 0. Result: 2564 passed, 7 skipped, 0 failed. The log has no `onTaskUpdate` timeout and no unhandled error. `npm run typecheck` exit code 0. `npm run lint` exit code 0, 10 warnings and 0 errors, the same warnings as the earlier run. NIL Roster `npm test` (`vitest run --exclude "tests/**"`) exit code 0, 284 passed. That script does not run `tests/**`. `npm run prove:recruiting-transfer` exit code 0.

## Source-state correction

Recorded base: `Rexfordd2/athlete-houze` `51fccdbafc093bee091e7e0925825032946bb63a` (`main`, merge of PR #35).

Source-state commit on this candidate: `b09bea839c93d5e686bf951e6990df640ac9b4fe`.

Implementation commit: `c64d1652a12dbd8d240f3002e6d0088259a55c7f`.

The patch against `51fccdbafc093bee091e7e0925825032946bb63a` was reviewed for `sk_live_` values, cloud key prefixes, private key blocks, and the local development password. The only connection strings in the new tests use the placeholders `local-only` and `placeholder`. The patch was not pushed.

This base did not contain `RELEASE_CANDIDATE_REPORT.md`, migration `0039`, or a recruiting-transfer sender. NIL Roster `main` (`Rexfordd2/nil-biz-matcher` `2534a012806c9190fd1c7b34a9bc8fd48731fb51`) has no recruiting-events receiver. The first implementation proved the route with Athlete Houze `src/lib/recruiting-transfer/http.ts`. The handoff rerun uses the NIL Roster Vite route instead.

Clean preservation checkouts, left detached and unmodified:

| Checkout | Path | SHA |
| --- | --- | --- |
| Athlete Houze base | `/tmp/preservation/athlete-houze-51fccdb` | `51fccdbafc093bee091e7e0925825032946bb63a` |
| NIL Roster main | `/tmp/preservation/nil-biz-matcher-main` | `2534a012806c9190fd1c7b34a9bc8fd48731fb51` |

## Correction

A row in `drizzle.__drizzle_migrations` is not evidence that a migration's tables exist, and it is not evidence that an adapter can write to them. Development application of `0039` verifies `information_schema` and a rolled-back write on the explicitly named local database `athlete_houze_transfer_dev`.

On that database, `to_regclass('drizzle.__drizzle_migrations')` was null while both transfer tables existed and the write probe rolled back. `journalUsedAsProof` is false.

Production migration guards, recruiting ownership flags (`ENABLE_RECRUITING_BOARD_BUILDS`, `ENABLE_RECRUITING_BOARD_DEV_SEED`, `ENABLE_RECRUITING_BOARD_INTERNAL_DIAGNOSTICS`), and NIL Roster cutover settings (`ATHLETE_HOUZE_REPORTING_MODE`, the production Houze report URL, the beta fail-closed project) are unchanged.

This candidate does not push, merge PR #39, rerun production, deploy, send email, or change production databases, authentication, or DNS.

## Sender and receiver

The sender posts only when `APP_ENV` is not `production` and the URL is `http://127.0.0.1` or `http://localhost` with path `/api/integrations/athlete-houze/recruiting-events`. HMAC matches app-report ingest. The outbox row is updated to `attempt_count + 1` before the request. A dropped response leaves `status = pending`. A later acknowledgement sets `delivered` and stores the authorized summary.

The NIL commit uses `ON CONFLICT DO NOTHING` for the inbox and this current-row guard:

`athlete_houze_recruiting_current.source_revision < EXCLUDED.source_revision`

The NIL route stays disabled unless `NIL_ROSTER_RECRUITING_RECEIVER_MODE=development` and the database URL is the named loopback database. The first proof used Athlete Houze `src/lib/recruiting-transfer/http.ts`. The handoff rerun used the NIL Vite process. Neither was a production deploy.

## Database assertions

Queried after the proof from the local servers, not from the function return values alone. Evidence file: `docs/recruiting-transfer/ROUNDTRIP_EVIDENCE.json`.

Houze `recruiting_transfer_outbox`:

| event_id | status | attempt_count | summary revision |
| --- | --- | --- | --- |
| houze-round-0001 | delivered | 1 | 1 |
| houze-lost-0001 | delivered | 2 | 4 |
| houze-older-0002 | delivered | 1 | 9 |

NIL `athlete_houze_recruiting_inbox` counts: one row each for `houze-round-0001`, `houze-lost-0001`, `houze-older-0002`, and `nil-newer-0009`.

NIL `athlete_houze_recruiting_current`:

| event_id | source_revision | nil_record_id |
| --- | --- | --- |
| houze-round-0001 | 1 | `92f3364f-d832-4d17-a108-c3f8e06f271f` |
| houze-lost-0001 | 4 | `ab9d74cf-61bd-47e0-a597-d1a4a1fc1a0c` |
| nil-newer-0009 | 9 | `adbe732d-1524-44cf-a91f-fcfd166a9e17` |

Round trip: Houze summary JSON matched the NIL current summary for revision 1.

Lost acknowledgement: the first response was destroyed after the NIL commit. Retry set `duplicate: true`, left one inbox row, and did not change `nil_record_id` or `updated_at` (`2026-09-30 21:26:28.410799+00` is the rollback row; the lost-ack row's `updated_at` was equal before and after retry).

Rollback: a disposable newer NIL revision 9 was inserted, the older Houze snapshot (revision 2) was restored to pending and replayed, and the revision 9 row's id, summary, and `updated_at` stayed `2026-09-30 21:26:28.410799+00`. Houze stored summary revision 9, which is the intact newer record.

## Vitest `onTaskUpdate`

Installed runner: Vitest `3.2.6` (package range `^3.2.4`). Config: `vitest.config.ts`, environment `node`, setup `src/test/vitest-session-dir-setup.ts`, `testTimeout` 30000, include `src/**/*.test.ts` and `services/recruiting-engine/tests/**/*.test.ts`. Pool is the Vitest 3 default, `forks`. The worker RPC timeout is birpc's `DEFAULT_TIMEOUT` of 60000 ms in `node_modules/vitest/dist/chunks/index.B521nVV-.js`. The message, if thrown, is `[vitest-worker]: Timeout calling "onTaskUpdate"` from `node_modules/vitest/dist/chunks/rpc.-pEldfrD.js`.

Three full `npx vitest run` executions on this Linux VM:

| Run | Passed | Failed | Pending | `onTaskUpdate` in stderr | Wall clock |
| --- | --- | --- | --- | --- | --- |
| Baseline before the migration-head assertion update | 2554 | 0 | 7 | no | about 36s |
| After the new tests, before the head expectation was updated | 2563 | 1 | 7 | no | about 37s |
| Final | 2564 | 0 | 7 | no | about 45s |

The one failure was `src/lib/college-universe/college-universe-surface.test.ts` expecting migration head `0038_unified_operating_system`. That assertion was updated to `0039_recruiting_transfer_outbox` and the 0039 file is still required to contain no `DROP TABLE`. It was not a worker timeout.

No worker or file failed with `onTaskUpdate`. Slowest baseline file was `src/lib/deployment/local-preview-settings.test.ts` at about 2.6s; it spawns `git` and `tsx` with child timeouts and completed. stderr for the baseline and final runs did not contain a worker id, a hanging file, or an RPC timeout. Timeouts were not raised, errors were not ignored, and the pass count was not treated as success while a failure was present.

## Eight conditional tests

Default Linux `vitest run` reports 7 pending tests. The eighth conditional test is platform-specific and ran here.

| # | Test | Default Linux result | Classification |
| --- | --- | --- | --- |
| 1 | `services/recruiting-engine/tests/service.test.ts` — completes one job against the existing football contact engine | skipped | `RECRUITING_ENGINE_INTEGRATION` is not `1`. Live engine job **not run**. |
| 2 | `src/lib/auth/preview-claim-neon.integration.test.ts` — atomically consumes a concurrent claim without Drizzle transactions | skipped | Requires `PREVIEW_DATABASE_ASSERTION=confirmed_non_production` and the Neon HTTP driver (`dbSupportsTransactions()` is false). Local Postgres has transactions, so this gate stays **not run**. |
| 3 | `legacy-share.integration.test.ts` — legacy approved/shareable cards with no scope stay out of public HTML | skipped in the default suite | Executed against `athlete_houze_schema_dev` on `127.0.0.1`. Passed. |
| 4 | same file — invalid review scopes authorize no coach-visible proof | skipped in the default suite | Same local run. Passed. |
| 5 | same file — establishes rejected, private, excluded, unlinked, and post-approval rows then keeps them out of HTML | skipped in the default suite | Same local run. Passed. |
| 6 | same file — honors withdrawal after prior publication and recovers only via explicit re-review | skipped in the default suite | Same local run. Passed. |
| 7 | same file — refuses new share links until a valid review scope exists | skipped in the default suite | Same local run. Passed. |
| 8 | `src/lib/deployment/local-preview-settings.test.ts` — refuses a symlink instead of copying settings from outside the checkout | executed | `it.skipIf(process.platform === "win32")`. Passed on Linux. |

## Gates

| Gate | Result |
| --- | --- |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass with 10 pre-existing warnings, 0 errors |
| `npx vitest run` | Pass, 2564 passed, 7 pending, 0 failed |
| Legacy share integration on `athlete_houze_schema_dev` | Pass, 5 tests |
| Linux symlink settings test | Pass |
| `npm run dev:migrate:0039` via the proof, database `athlete_houze_transfer_dev` | Pass, catalog plus rolled-back write |
| `npm run prove:recruiting-transfer` | Pass. The handoff rerun also passed, exit code 0, against the NIL Vite route |
| Preview Neon HTTP claim | **Not run** |
| Live football-contact-engine job (`RECRUITING_ENGINE_INTEGRATION=1`) | **Not run** |
| `npm run prod:migrate:0038:apply` | **Not run** |
| Production deploy workflow, PR #39 merge, DNS, auth, email | **Not run** |

`npm run build` (`next build --webpack`, Next.js 16.2.9) completed successfully. It was not deployed. The production deploy workflow is a required gate and stays **not run**.

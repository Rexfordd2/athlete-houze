# Local application journey — 2026-10-02

This report is separate from `docs/recruiting-transfer/evidence/native-20261002/`. The native proof was not rerun.

Follow-up, without replacing this record: `docs/recruiting-transfer/evidence/preview-safety-20261002/PREVIEW_SAFETY.md`.

## Source

| Repository | Branch | Starting SHA | Ending SHA |
| --- | --- | --- | --- |
| Athlete Houze | `recovery/migration-rehearsal-20261001` | `9623fc729aa2efd067556fdd33cf771ac8d14119` | commit that adds this report |
| NIL Roster | `recovery/nil-workflow-candidate` | `e6ca6ebf0c781a1653101bd049813c138be85f8d` | `db0f9dbea7fa12ee00b65d7655b8307fb54aa0de` |

Ending commits are local only. They are not pushed.

Native proof schema mode: `explicit_prerequisite_subset`. That subset is `0000`, `0013`, `0020`, `0021`, `0033`, `0039`–`0042`. It does not include `0018_authenticated_athlete_ownership.sql`.

The application database used the reviewed full-schema reconstruction, including `0018` and the transactional `0003` default adapter. Evidence: `docs/recruiting-transfer/evidence/local-app-schema-20261002/SCHEMA_EVIDENCE.json`. Drizzle journal was not written. Historical SQL was not rewritten.

NIL applied the 14 files in `supabase/migrations/`, recorded as runner bookkeeping in `public.local_stack_migrations`, after GoTrue roles and the real `auth` schema existed.

## Runtime

- Node v22.11.0
- Next.js 16.2.9 on `http://localhost:3000`
- Vite v5.4.21 on `http://127.0.0.1:5173`
- Houze PostgreSQL 16.14, database `athlete_houze_transfer_dev`, container `houze-transfer-app-db`, published `127.0.0.1:55440`
- NIL PostgreSQL 17.11, database `nil_roster_transfer_dev`, published `127.0.0.1:55442`
- GoTrue `supabase/gotrue:v2.196.0`, gateway `127.0.0.1:55441`
- PostgREST `postgrest/postgrest:v14.17`
- Kong `kong:3.9.3`
- Mailpit `127.0.0.1:55444`
- Houze `APP_ENV=local`. Transfer mode is development. No query string on the local database URL.

## Connection timeout

postgres.js default `connect_timeout` is 5 seconds. An earlier fresh connection through Docker Desktop's published loopback port took about 8 seconds and failed at that boundary.

The selector now returns 20 seconds only when the host is `127.0.0.1`, `localhost`, or `::1` and the process is not classified as production or preview (`APP_ENV`, `NODE_ENV`, or `VERCEL_ENV`). A database name containing `dev` does not select the longer timeout. The classifier does not log the URL.

Measured on the warm published port during this pass, using the application client and the local URL, without printing the URL:

| Attempt | Timeout | Result | Elapsed |
| --- | --- | --- | --- |
| Former boundary | 5 seconds | connected | 161 ms |
| Selected local value | 20 seconds | connected | 20 ms |
| Second selected connection | 20 seconds | connected | 29 ms |

The 8-second failure was not reproduced on the already-running port. The 20-second loopback allowance remains so a later cold Docker connect still clears the measured 8-second cost. Hosted and production-classified targets stay at 5 seconds.

Application route timings after the Houze dev server restart, all signed in, none `user_provisioning_failed`, none `CONNECT_TIMEOUT`:

- `GET /dashboard` 200 in 49s on first compile, then 200 in 5.5s
- `GET /dashboard/athlete-graph?tab=sources` 200 in 6.3s
- `GET /api/recruiting-board/{session}` 200 in 3.7s, then 200 in 131ms
- After sign-out and sign-in, `GET /dashboard/recruiting-board/board?session=…` 200 in 498ms
- Counts stayed 1 user, 1 athlete, 1 athlete link

## Journey

| Step | Result | Evidence |
| --- | --- | --- |
| Houze Clerk sign-in | PASS | Development password sign-in returned to the owned board. No email-only fallback. |
| Internal-user lookup | PASS | `[athlete-context] … READY ready`. Users stayed 1. |
| Repeat lookup reuses the user | PASS | Later dashboard, graph, and board requests stayed READY. No second user. |
| Athlete resolution | PASS | Dashboard rendered the signed-in athlete. Athletes stayed 1. Links stayed 1. |
| Dashboard refresh | PASS | Second `GET /dashboard` 200. |
| Two database routes | PASS | Graph sources and the owned recruiting-board session both returned 200. |
| No provisioning failure | PASS | No `user_provisioning_failed` in this server log. |
| No 5-second connect failure | PASS | Route handlers completed. Selected timeout is 20s for this local target. |
| No duplicate athlete | PASS | users=1, athletes=1, links=1 after refresh and sign-in. |
| NIL GoTrue and PostgREST | PASS | Gateway, auth, rest, db, and mailpit healthy on loopback. `auth.users` comes from GoTrue. |
| NIL password sign-in | PASS | Owner signed in with `signInWithPassword`. Email-only login was not used. |
| Consented pairing | PASS | `POST /api/integrations/nil-roster/complete-link` 200. One linked identity. |
| Football intake and program selection | PASS | Owned local board session completed earlier and still rendered Angelo State on Best 25. Dev-seed was not used. |
| Recruiting decision | PASS | FitMap Keep for Angelo State stayed pressed after refresh. |
| Transfer delivery | PASS | Outbox status `delivered`, decision `interested`, one NIL current row. |
| Decision visible in NIL | PASS | Owner board showed Angelo State / interested. |
| Shortlist save | PASS | Account RPC saved synthetic "Local Rehearsal Program" as Shortlisted. The search button requires Google Places, which was not called. |
| Outreach draft | PASS | Draft saved from the blast page. Notice: no message was sent. Recent outreach stayed empty. |
| Refresh persistence | PASS | Draft subject and program restored. Keep stayed selected. |
| Sign-out and sign-in | PASS | NIL owner board restored both records. Houze sign-out redirected the private board to `/sign-in`; sign-in returned to the same board. Counts stayed 1. |
| Private graph summary | PASS | Sources tab, owner session: "Angelo State University" / "Your saved shortlist decision: interested." |
| Second-account isolation | PASS | A second GoTrue account saw 0 targets, 0 current rows, and 0 drafts. Updates matched 0 rows. Owner rows stayed intact (`auth.users`=2, targets=1, current=1, owner draft=1). |
| Houze second Clerk account | NOT RUN | The signed-out owner was redirected away from the private board. A second Clerk user was not provisioned. |
| Disconnect | PASS | `POST …/server-disconnect` 200. Identity `disconnected`. NIL link revoked. Link state `disconnected`. |
| Transfer after disconnect | PASS | FitMap Compare returned 400. Page text: connect the owned NIL account before transferring. Outbox stayed 1 delivered row. |
| Reconnect | PASS | New code redeemed. `complete-link` 200. One active identity, one active NIL link, one current row. Three pairing intents are consumed and none are open. |

Pairing codes, passwords, database URLs, HMAC values, and anon keys are omitted.

## Commands

Houze schema, already applied to the disposable database:

```text
node scripts/dev-migration-rehearsal/apply-local-app.mjs
node scripts/dev-migration-rehearsal/probe-local-app.mjs
```

NIL stack:

```text
node scripts/local-transfer-stack/up.mjs
```

Stop only that stack, from `scripts/local-transfer-stack`:

```text
docker compose stop
```

Do not use `docker compose down -v`. Do not start this database with the Supabase CLI.

Focused checks:

```text
npx vitest run src/db/loopback-connect-timeout.test.ts src/middleware.test.ts
```

NIL:

```text
npx vitest run api/_lib/loopbackConnectTimeout.test.ts
```

Both passed (Houze 25 tests, NIL 4 tests).

## Production-readiness gaps

- Recruiting transfer stays disabled unless `AH_RECRUITING_TRANSFER_MODE=development` and the database is the named loopback database with no query string.
- Several Houze pages still wrap queries in a 6 second `withDbTimeout`. A cold 8 second Docker connect can fail those pages even though `connect_timeout` is 20 seconds.
- NIL program search still requires Google Places. The shortlist proven here used the account save RPC with synthetic data.
- Several localhost Clerk cookies can make a route handler look signed out while the dashboard still renders. The server-action bypass does not weaken `auth.protect()` for ordinary requests.
- The local NIL cluster has no named volume. `docker compose down` drops it. `stop` keeps it.
- No production database, preview deploy, DNS change, or outbound recruiting email was performed.

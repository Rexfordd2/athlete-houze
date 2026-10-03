# Preview safety and Houze isolation — 2026-10-02

This report is a follow-up to `docs/recruiting-transfer/evidence/application-journey-20261002/APPLICATION_JOURNEY.md`. It does not replace that journey or `docs/recruiting-transfer/evidence/native-20261002/`. The native PostgreSQL proof was not rerun. The earlier authenticated journey was not rerun.

## Source

| Repository | Branch | Starting SHA | Ending SHA |
| --- | --- | --- | --- |
| Athlete Houze | `recovery/migration-rehearsal-20261001` | `7ba92d02f0e4c31e31a91f6f6d224a418eabc093` | commit that adds this report |
| NIL Roster | `recovery/nil-workflow-candidate` | `db0f9dbea7fa12ee00b65d7655b8307fb54aa0de` | unchanged |

Both starting commits were present and the working trees were clean before this pass. Nothing was pushed.

## Timeout policy

Before: postgres.js loopback development `connect_timeout` was 20 seconds. Athlete Graph still raced queries at 6 seconds, and one Graph assembly call at 8 seconds. Intelligence used 8 seconds. `withDbTimeout` still defaults to 6 seconds for every other caller.

After, one classifier in `src/db/loopback-connect-timeout.ts` decides both numbers:

| Classification | Connect timeout | Graph / Intelligence deadline |
| --- | --- | --- |
| Loopback development (`127.0.0.1`, `localhost`, `::1`) | 20 seconds | 28 seconds (connect allowance plus 8 second query margin) |
| Hosted hostname, preview, production, `NODE_ENV=production`, `VERCEL_ENV=preview` | 5 seconds | the caller's existing 6 or 8 seconds |

The database name is not part of the decision. The classifier does not log the URL or password.

Local `.env.local` classification, URL not printed:

- connect timeout 20 seconds
- Graph profile deadline 28000 ms
- Graph assembly deadline 28000 ms
- Intelligence deadline 28000 ms
- same URL classified as preview: connect timeout 5 seconds, Graph deadline 6000 ms, Intelligence deadline 8000 ms

## Graph and Intelligence routes

The Houze dev server was restarted so it loaded the new deadline. PostgreSQL container `houze-transfer-app-db` was restarted before each route so the host connection was new. `pg_stat_activity` showed one host backend created after each restart.

| Route | Result | New backend start (UTC) | Timeout |
| --- | --- | --- | --- |
| `GET /dashboard/athlete-graph?tab=sources` | 200 in 11.7s (application code 7.7s). Private summary showed Angelo State University, interested. | 2026-10-03 02:10:44 | no |
| `GET /dashboard/intelligence` | 200 in 14.8s (application code 10.2s). Findings rendered. | 2026-10-03 02:11:58 | no |

A separate new `postgres.js` client, after a third container restart and before any other host connection, completed `select 1` in 1337 ms with connect timeout 20 seconds. It did not time out.

The earlier ~8 second published-port delay was not reproduced on these restarts. The Graph request's 7.7 seconds of application time is longer than the previous 6 second deadline, and the page still returned 200. That is the deadline change under a new connection, not a claim that an 8 second connect was observed again.

## Houze second Clerk account

PASS. Clerk development instance only. No production Clerk project.

Account A is the existing synthetic development user. Account B is a second synthetic development user created through sign-up and the setup form. Account B was not inserted with SQL.

| Check | Result |
| --- | --- |
| Users after Account B sign-in, before setup | 2 users, 1 athlete |
| After Account B completed setup | 2 users, 2 athletes, 2 self relationships |
| Older athlete `119a65af` | 1 self link, 1 NIL identity, 1 board, 3 pairing intents, 1 outbox row |
| Newer athlete `37bb26e9` | 1 self link, 0 identities, 0 boards, 0 pairing intents, 0 outbox rows |
| Account B Graph sources | 200. No "Recruiting progress from NIL Roster". No Angelo State summary. NIL Roster shown as not connected. |
| Account B `GET /api/recruiting-board/b136bfc1-07ed-4d7a-8542-6cad09311d28` | 404 `Not found`. The board page said the board could not be loaded. |
| Account B `PATCH` that session's FitMap decision | 404 `Not found` |
| Account B `POST /api/integrations/nil-roster/complete-link` without NIL HMAC | 401 `AUTH_NOT_CONFIGURED`. Pairing intents stayed 3, all on the older athlete. |
| Account A signed back in | Graph sources again showed Angelo State University, interested. Board API 200. Counts stayed 2 users, 2 athletes, 1 identity, 1 board, 1 outbox, 3 pairing intents. |

No Clerk secret or session token was recorded.

## Transfer rehearsal gate

`AH_RECRUITING_TRANSFER_MODE=development` is allowed only when `APP_ENV` is `local`, `development`, or `test`, the runtime is not preview or production, and `DATABASE_URL` is a loopback Postgres URL whose database name is `athlete_houze_transfer_dev` with no query string. The name alone does not allow a hosted host. Missing and malformed URLs are denied. Thrown errors say "Recruiting transfer is disabled" or "requires its named local database" and do not include the URL.

| Case | Result |
| --- | --- |
| development + 127.0.0.1 + expected database | allowed |
| development + localhost + expected database | allowed |
| development + ::1 + expected database | allowed |
| `APP_ENV=local` + loopback + expected database | allowed |
| development + hosted hostname + expected database | denied |
| development + loopback + wrong database | denied |
| `APP_ENV=preview` + loopback + expected database | denied |
| `VERCEL_ENV=preview` + loopback + expected database | denied |
| production + loopback + expected database | denied |
| production + hosted hostname | denied |
| missing `DATABASE_URL` | denied |
| malformed `DATABASE_URL` | denied |
| hosted hostname + `nil_roster_transfer_dev` | denied |
| hosted hostname + `athlete_houze_transfer_dev` | denied |
| transfer mode off | denied |

`src/instrumentation.ts` calls `assertRecruitingTransferStartup` when the Node server starts. It does not run that check during `NEXT_PHASE=phase-production-build`, because `next build` sets `NODE_ENV=production` while compiling. A preview server that is forced to `AH_RECRUITING_TRANSFER_MODE=development` still throws "Recruiting transfer is disabled" at startup.

## Preview classification rehearsal

Isolated `next build --webpack` with `APP_ENV=preview`, `VERCEL_ENV=preview`, `NODE_ENV=production`, `AH_RECRUITING_TRANSFER_MODE=off`, and a non-routable `192.0.2.1` database URL. No hosted database was contacted.

The first attempt compiled and finished TypeScript, then the process exited 1 on `uncaughtException Error: kill EPERM`. That is the same Next worker-kill error seen earlier in local dev. It is not a transfer-mode failure. The retry completed: compile succeeded, TypeScript finished, 35 static pages generated, exit 0.

A separate startup classification, using a loopback URL with the expected database name and preview runtime, did not open a database connection:

- transfer mode forced `development`: throws `Recruiting transfer is disabled`, and the message does not contain the URL
- transfer mode `off`: startup check returns
- preview connect timeout: 5 seconds
- preview Graph deadline: 6000 ms
- preview Intelligence deadline: 8000 ms

`next start -p 3010` with preview classification and `AH_RECRUITING_TRANSFER_MODE=development` printed Ready, then failed server preparation: `An error occurred while loading instrumentation hook: Recruiting transfer is disabled`. The process was stopped. It did not use a hosted database.

## Checks

```text
npx vitest run src/db/loopback-connect-timeout.test.ts src/lib/recruiting-transfer/rehearsal-gate.test.ts src/lib/recruiting-transfer/application-config.test.ts src/middleware.test.ts
```

33 passed.

```text
npx vitest run src/lib/auth/ownership.test.ts src/db/loopback-connect-timeout.test.ts src/lib/recruiting-transfer/rehearsal-gate.test.ts src/middleware.test.ts
```

73 passed.

NIL, unchanged code:

```text
npx vitest run api/_lib/loopbackConnectTimeout.test.ts
```

4 passed.

`npx tsc --noEmit` exited 0.

Preview `npx next build --webpack` retry exited 0. The first attempt exited 1 on `kill EPERM` after TypeScript finished.

## Secrets review

No `.env` file, password, HMAC, JWT, anon key, or session token is in this report or the new tests. Tests use the fixture password `super-secret-password` and assert it is absent from classifier output and thrown errors.

## Remaining gaps

- No hosted preview deploy, hosted database, DNS change, or production Clerk project was used.
- The ~8 second Docker published-port delay was not reproduced on this machine during the new-connection checks.
- `withDbTimeout` remains 6 seconds for pages other than Athlete Graph and Intelligence.
- NIL program search still requires Google Places for the interactive shortlist UI.
- The local NIL cluster has no named volume. `docker compose stop` keeps it. `down` drops it.

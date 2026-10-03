# Deployment-environment preview candidate

Recorded 2026-10-03 in the local deployment-capable checkout. This candidate is a new commit reconstructed here. It is not `e6d42033f49d92b9429a7c7bf84b58afb5d6cf5b` and it is not `b02e2b8320f6358dc5161764b03e28f336b3051a`.

## Identity

| Item | Value |
| --- | --- |
| Repository | `C:/Users/13109/Desktop/Athlete Houze` |
| Origin | `https://github.com/Rexfordd2/athlete-houze.git` |
| Branch | `recovery/deployment-environment-preview-candidate-20261003` |
| Reconstruction baseline | `b02e2b8320f6358dc5161764b03e28f336b3051a` |
| Old unavailable candidate 1 | `b02e2b8320f6358dc5161764b03e28f336b3051a` (historical reference; the object was present locally and used only as the parent baseline) |
| Old unavailable candidate 2 | `e6d42033f49d92b9429a7c7bf84b58afb5d6cf5b` (not present; not used) |
| Old evidence SHA | `38817a92ac19b8765c270ce6272a3ac779ff73c8` (not present; not used) |
| New application candidate | `be7e9a564eee7528d9e4fa92bcf41297aa8be394` |
| NIL Roster checkout | `C:/Users/13109/Downloads/Recruiting-Release-Rehearsal-2026-10-01/recruiting-release-rehearsal/nil-roster` at `db0f9dbea7fa12ee00b65d7655b8307fb54aa0de` on `recovery/nil-workflow-candidate` |

## Source gap matrix

Compared against the baseline source, not against historical PASS reports.

| Behavior | Result |
| --- | --- |
| Loopback database classification | PRESENT |
| Local Postgres connect timeout | DIFFERENT before this commit: a missing, empty, or unknown runtime on loopback received 20 seconds. Now PRESENT and fail-closed. |
| Graph database operation deadline | PRESENT. Caller 6000 ms becomes 28000 ms only for permitted local loopback. The progress-tab assembly caller remains 8000 ms and uses the same helper. |
| Intelligence database operation deadline | PRESENT. Caller 8000 ms becomes 28000 ms only for permitted local loopback. |
| Preview/production timeout containment | PRESENT |
| `AH_RECRUITING_TRANSFER_MODE` fail-closed guard | PRESENT. It now uses the same positive local-runtime helper as the timeout policy. |
| Preview database classification | PRESENT |
| Production database fingerprint guard | PRESENT |
| Clerk internal-user provisioning | PRESENT |
| Athlete provisioning/reuse | PRESENT |
| Ownership authorization | PRESENT |
| Graph recruiting source | PRESENT |
| Intelligence recruiting source | PRESENT |
| NIL pairing | PRESENT |
| Transfer delivery | PRESENT |
| Disconnect/reconnect | PRESENT |

## Source changes

- `src/db/loopback-connect-timeout.ts`
- `src/db/loopback-connect-timeout.test.ts`
- `src/lib/recruiting-transfer/rehearsal-gate.ts`

Permitted local runtimes are `local`, `development`, and `test`, and only when the runtime is not hosted, preview, or production. Missing, empty, and unknown runtimes keep the 5 second connect allowance and the caller deadline. Local deadlines remain connect allowance plus the 8 second query margin (28000 ms).

## Authenticated product routes

Clerk classes used: `pk_test_` and `sk_test_`. Live keys were present in other local files and were not loaded into the dev server. `APP_ENV=development`. `AH_RECRUITING_TRANSFER_MODE` was unset. Database identity: loopback `127.0.0.1:55440`, name `athlete_houze_transfer_dev`. Schema tables for users, athletes, recruiting targets, and transfer tables were present. No hosted database was contacted.

Sign-in used an existing synthetic development account. Subject prefix `user_3K9FB`. The dashboard rendered for that account. Internal user resolution PASS. Athlete resolution PASS. That subject owns one athlete, prefix `119a65af`. Display name `Athlete`.

A local synthetic target was inserted only in the disposable database: school `Synthetic Route Validation University`, status `interested`. No external message was sent and no profile was published.

### Cold Graph

Postgres container `houze-transfer-app-db` restarted at `2026-10-03T17:52:37Z`. `pg_isready` at `2026-10-03T17:52:46Z`. Postmaster log: ready to accept connections at `2026-10-03T17:52:45.874Z`. No client backends existed before the request. Connection logging was not yet enabled, so this request does not have a `postgres.js` pid. The following request returned the row that exists only in this database.

`GET /dashboard/athlete-graph` HTTP 200 in 28.0s total (Next compile 23.0s, application code 2.9s). No redirect to `/sign-in`. No `CONNECT_TIMEOUT`. No operation-deadline error. The page rendered Target schools: Synthetic Route Validation University. Selected connect timeout 20 seconds. Selected Graph deadline 28000 ms.

### Cold Intelligence

Separate restart requested at `2026-10-03T17:55:05Z`. Ready at `2026-10-03T17:55:08.502Z`. New backend: pid 47, `application_name=postgres.js`, client `172.17.0.1`, connection received `2026-10-03T17:55:32.533Z`, authorized `2026-10-03T17:55:32.727Z`, database `athlete_houze_transfer_dev`.

`GET /dashboard/intelligence` HTTP 200 in 27.9s total (Next compile 16.9s, application code 10.6s). No sign-in redirect. No `CONNECT_TIMEOUT`. No operation-deadline error. Findings rendered a deterministic brief ("via deterministic") and cross-source gaps. No paid or live external AI provider was required. Selected connect timeout 20 seconds. Selected Intelligence deadline 28000 ms.

### Session and ownership

Dashboard, Graph, and Intelligence were opened again in the same browser session. The session stayed on the dashboard tools. Graph still showed Synthetic Route Validation University. Intelligence rendered another deterministic brief. User count stayed 2. Athlete count stayed 2. The signed-in subject still has one ownership row and one synthetic target. No duplicate internal user or athlete was created by the refreshes.

A second browser account was not signed in. Ownership authorization for a different account is covered by `src/lib/auth/ownership.test.ts` (42 tests) on this candidate. Browser isolation for account B was not executed.

## Full NIL journey

NOT REQUIRED. The candidate delta is the local timeout fail-closed rule and sharing that runtime check with the rehearsal gate. Auth, pairing, transfer delivery, and ownership runtime were not changed. The NIL Roster checkout was not modified.

## Regression

| Check | Result |
| --- | --- |
| Timeout, deadline, rehearsal, application-config, middleware, ownership, recruiting-transfer, preview-env tests | 13 files, 133 tests, passed |
| `npx tsc --noEmit` | exit 0 |
| Preview build `next build --webpack` | exit 0, 35 static pages |
| Preview build database | synthetic host `192.0.2.1`, not a hosted database |

## Preview classifier

Synthetic `APP_ENV=preview` and hosted non-loopback fixture:

- connect timeout 5 seconds
- Graph deadline 6000 ms
- Intelligence deadline 8000 ms
- loopback extension not selected
- transfer rehearsal denied, including preview plus loopback with mode `development`
- production fingerprint match rejected
- a different host was not classified as production

Operator-held preview values were classified in memory and not printed:

- publishable key `pk_test_`
- secret key `sk_test_`
- `APP_ENV=preview`
- transfer mode absent
- database host not loopback
- database name `athlete_houze_football_beta_preview`
- connect timeout 5 seconds
- Graph deadline 6000 ms
- Intelligence deadline 8000 ms
- rehearsal denied
- production fingerprint not matched

No connection was opened to that hosted database.

## Boundaries

No production deploy. No preview deploy. No production database query. No hosted preview database query. No production Clerk key used. No DNS change. No Cloudflare variable change. No recruiting email. No public profile publication.

## PREVIEW READINESS

PASS for this candidate, limited to the local gates above. Browser account-B isolation was not run. The next step is an isolated preview deploy of `be7e9a564eee7528d9e4fa92bcf41297aa8be394` only, with `AH_RECRUITING_TRANSFER_MODE` off. This record does not deploy it.

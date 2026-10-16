# P3A — zero-new-recurring-cost preparation manifest

Release score: **57/100, NO-GO.** Nothing in this file is new end-to-end evidence. P2 disposable proofs are not reused as hosted authenticated acceptance.

This is preparation only. No cloud project was created, no Vercel variable was written, nothing was deployed, pushed, or merged, and no existing database was read or migrated. It extends `p3-preview-isolation-and-founder-action.md`, `p3-supervised-pilot-operations.md`, and `p3-production-main-reconciliation.md`; where this file is more specific (branch, candidate SHA, frozen resources, Supabase quota), this file wins.

## 1. Verified source

Read with `gh pr view` and `git rev-parse` on 2026-10-13.

| Repo | PR | Head branch | Head SHA | Base |
| --- | --- | --- | --- | --- |
| Athlete Houze | #51 (open) | `cursor/p3-authenticated-acceptance-b303` | `458486be8bb8d7c66c3f9380d509a17fe3b07adc` | `cursor/p2-vanta-houze-ingest-b303` @ `deeadeea34cd6516a573b5f33a831263a07204fd` (#50) |
| Vanta | #22 (open) | `cursor/p3-authenticated-acceptance-b303` | `6f87298a50984d378008602b1e83fef23625c733` | `cursor/p2-vanta-movement-proof-b303` @ `9954235071abf66140753a85d99d915853b726eb` (#21) |

The P3A guard and rehearsal files are additional commits on top of those heads, so the candidate SHA that a hosted preview must report changes with them. The release SHA to check is the one the founder-approved redeploy actually builds; record it as `P3_EXPECTED_RELEASE_SHA` at that time.

Vercel branch previews (team `athleteledger`, Pro):

| App | Vercel project | Branch alias | Observed |
| --- | --- | --- | --- |
| Athlete Houze | `athlete-houze` (`prj_LaLBookIyWM346GsKzDqYb670bfT`) | `athlete-houze-git-<truncated-slug>-athleteledger.vercel.app`. The label exceeds 63 characters, so Vercel truncates it and adds a hash. Copy the exact alias from the deployment page. | READY (founder report); not re-read here |
| Vanta | `vanta` | `vanta-git-cursor-p3-authenticated-acceptance-b303-athleteledger.vercel.app` | `GET /api/launch/status` → HTTP 302 to `vercel.com/sso-api` at 2026-10-13T18:23:45Z, no cookies |

A 302 to SSO only shows that the alias exists. It does not show anything about isolation.

### Security contracts, unchanged

- Authenticated E2E target guard: `src/lib/deployment/authenticated-e2e-safety.ts`. Refuses production `DATABASE_URL` (pooler and direct), missing `PREVIEW_DATABASE_ASSERTION`, and non-`pk_test_`/`sk_test_` Clerk keys. No override flag.
- Preview runtime guard: `validatePreviewRuntimeEnv` in `src/lib/deployment/preview-environment.ts`.
- Vercel bypass: `src/lib/deployment/vercel-protection-bypass.ts` sends `x-vercel-protection-bypass` only to the Playwright base origin. Deployment Protection stays on.
- Clerk runner: `playwright.config.ts` → `e2e/clerk.global.setup.ts` → `gateAuthenticatedAcceptance`. Credentials come from `e2e/.env.clerk.testing.local`.
- Signed reports: Houze `POST /api/app-reports` verifies `APP_REPORT_HMAC_SECRET`. Vanta signs with `ATHLETE_HOUZE_REPORT_HMAC_SECRET` and sends only when `ATHLETE_HOUZE_REPORTING_MODE=canary` (`src/lib/athlete-houze-reporter.ts`).
- Vanta trusted role: `app_metadata.role` only (`src/lib/auth/session-role.ts`).

### What P3A adds

| File | Purpose |
| --- | --- |
| `src/lib/deployment/p3-preview-isolation.ts` (+ `.test.ts`, 47 cases) | P3 checks layered on the guards above. Rejects production and the frozen legacy preview database, `APP_ENV` other than `preview`, Clerk keys whose frontend API is not `*.clerk.accounts.dev`, a production or legacy `SITE_URL`, a short or unattested HMAC, and demo/operator flags. Also defines the hosted-health contract and the Playwright target rule. |
| `playwright.config.ts` | One added call: with `AH_P3_ACCEPTANCE=required`, the run aborts at config load unless the base URL is an `athlete-houze-*-athleteledger.vercel.app` preview, a bypass secret is present, and a full 40-character expected SHA is set. Ordinary runs are unchanged. |
| `scripts/p3-preview-preflight.ts`, `.env.p3.preview.example` | Checks a private copy of the Preview values before they are entered in Vercel. `--hosted` adds one bypass-header `GET /api/healthz`. Prints names and a 12-character secret fingerprint, never values. |
| `scripts/p3-empty-db-prepare.ts`, `drizzle.p3.config.ts` | Empty-database schema preparation. Contains no DROP, TRUNCATE, or DELETE. Refuses any database that already has a table, enum, or `drizzle` schema. |

There is no second auth framework and no second Playwright runner.

## 2. Frozen-resource inventory

Never read, migrate, seed, reset, or copy from these during P3. Every P3 guard refuses them by name.

| Resource | Identifier (non-secret) | Why frozen |
| --- | --- | --- |
| Houze production Neon | endpoint `ep-rough-shadow-adoal8x9` (pooler `ep-rough-shadow-adoal8x9-pooler.c-2.us-east-1.aws.neon.tech`), project `spring-king-25884763` | Production athlete data |
| Houze football-beta preview Neon | project `broad-smoke-50912630`, endpoint `ep-spring-base-atxgcqmq`, db `athlete_houze_football_beta_preview` | Founder reports `beta-preview/main` is not empty (96 athlete records, 17 consent records), provenance unknown. The founder should confirm this is the same branch; P3A freezes the endpoint either way. |
| Legacy preview hosts | `athlete-houze-football-beta-preview.athlete-houze.workers.dev`, `beta.athletehouze.com` | Bound to the frozen database |
| Houze production site | `athletehouze.com`, `www.athletehouze.com` | Production |
| Vanta production Supabase | `puwjpnmlfwaxtrjtxxsj` | Production; the current P2 preview reports this project |
| GameSpeed production Supabase | `juyggnkcwfwdbhguzdgn` | Production |
| Paused Supabase projects in org Velox | (any) | Do not reactivate |
| Clerk production instance | live keys `pk_live_`/`sk_live_` and its frontend API | Production auth |
| Older branch Preview variables | `cursor/ecosystem-external-task-handoff` (Clerk and Neon **names** only) | Provenance unverified. Do not copy the values until the founder confirms privately that the Clerk publishable key decodes to `*.clerk.accounts.dev` and the Neon endpoint is not one of the endpoints above. `scripts/p3-preview-preflight.ts` performs both checks on a private copy without printing values. |
| Legacy tooling | `scripts/preview-db-migrate*.ts`, `drizzle.preview.config.ts` | `preview-db-migrate.ts` runs `DROP SCHEMA public CASCADE` and `DROP SCHEMA drizzle CASCADE`. It and `drizzle.preview.config.ts` require `ep-spring-base-atxgcqmq`. Left unchanged and not used for P3. |
| Production-only history | migrations `0039`–`0042`, `src/lib/recruiting-transfer/**`, the 15 production-only commits | Deferred to the separate reconciliation gate (section 8) |

## 3. Branch-scoped Preview variables — Athlete Houze

Scope for every row: Vercel team `athleteledger` → project `athlete-houze` → Environment **Preview** → Git branch **`cursor/p3-authenticated-acceptance-b303`** only. Do not set them on all Preview branches or on Production. Values stay in Vercel and in the gitignored `.env.p3.preview.local`.

| Name | Required value class | Rejected (checked by `p3PreviewEnvFailures`) |
| --- | --- | --- |
| `APP_ENV` | `preview` | `production`, unset (Vercel's `NODE_ENV=production` then resolves to production), `preview_readonly` |
| `PREVIEW_DATABASE_ASSERTION` | `confirmed_non_production` | anything else |
| `PRODUCTION_DATABASE_HOST_FINGERPRINT` | `ep-rough-shadow-adoal8x9-pooler.c-2.us-east-1.aws.neon.tech` | missing |
| `DATABASE_URL` | Pooled URL of the **new, empty** P3 Neon database | production endpoint (pooler or direct), `ep-spring-base-atxgcqmq`, any Supabase host, any endpoint other than `P3_NEON_ENDPOINT_ID` |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `pk_test_…` that decodes to `<slug>.clerk.accounts.dev` | `pk_live_`, a test-prefixed key on a custom domain, the production frontend API |
| `CLERK_SECRET_KEY` | `sk_test_…` from the same development instance | `sk_live_` |
| `SITE_URL` | Exact branch alias, `https://`, no path | `athletehouze.com`, `www.`, `beta.`, the workers.dev host, other teams, the Vanta origin |
| `APP_REPORT_HMAC_SECRET` | Newly generated, 32 characters or more (for example `openssl rand -hex 32` on the founder's machine) | short; any production secret. The production value is never read for comparison; the founder attests freshness instead. |
| `LEGAL_PRIVACY_VERSION`, `LEGAL_TERMS_VERSION`, `LEGAL_APPROVED_AT`, `LEGAL_APPROVED_BY`, `LEGAL_DOCUMENTS_EFFECTIVE_AT`, `LEGAL_PRIVACY_CONTENT_HASH`, `LEGAL_TERMS_CONTENT_HASH`, `LEGAL_APPROVAL_BASIS=founder_operator` | From a real founder approval (section 7) | invented values |
| `AUTHENTICATED_WORKFLOW_READY` | Leave **unset** until stage 2 passes, then `true` on this branch only | set before isolation is proven |
| `ENABLE_DEMO_MUTATIONS`, `ENABLE_DEMO_RESET`, `ENABLE_OPERATOR_UI`, `NEXT_PUBLIC_DEMO_MODE` | `false` | `true` / `1` |

Local-only attestations in `.env.p3.preview.local` (not needed in Vercel): `P3_NEON_ENDPOINT_ID`, `P3_DATABASE_ASSERTION=confirmed_empty_p3_disposable`, `P3_HMAC_PROVENANCE=generated_fresh_for_p3_preview`, optional `PRODUCTION_CLERK_FRONTEND_API` (public host, used only for refusal).

Private CI only (GitHub Actions secrets or an operator shell, never Vercel runtime): `VERCEL_AUTOMATION_BYPASS_SECRET`, `PLAYWRIGHT_BASE_URL`, `P3_EXPECTED_RELEASE_SHA`, the Clerk test keys, `E2E_USER_*_EMAIL`.

## 4. Branch-scoped Preview variables — Vanta

Scope: team `athleteledger` → project `vanta` → Preview → branch `cursor/p3-authenticated-acceptance-b303` only. Checker: Vanta `node scripts/p3-preview-preflight.mjs` (`scripts/lib/p3-preview-isolation.mjs`, 38 cases).

Vanta's existing `runReleaseEnvPreflight` pins `puwjpnmlfwaxtrjtxxsj`. It therefore passes the unsafe preview and fails an isolated one, and a Vanta test now records that behavior. Do not use it as the P3 gate.

| Name | Required value class | Rejected |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<new-ref>.supabase.co` | `puwjpnmlfwaxtrjtxxsj`, `juyggnkcwfwdbhguzdgn`, any ref other than `P3_SUPABASE_PROJECT_REF`, http |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon key of that project | JWT `ref` from another or frozen project; `role` other than `anon`; an opaque `sb_publishable_` key without `P3_SUPABASE_KEY_PROVENANCE` |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role of that project, server-only | the same mismatches; any `NEXT_PUBLIC_*SERVICE_ROLE*`/`*SECRET*` |
| `NEXT_PUBLIC_APP_URL` | `https://vanta-git-cursor-p3-authenticated-acceptance-b303-athleteledger.vercel.app` (confirm on the deployment page) | `vanta-beta.vercel.app`, other teams, the Houze origin |
| `INTERNAL_READINESS_SECRET` | New preview-only value | the production value |
| `NEXT_PUBLIC_DEMO_MODE`, `NEXT_PUBLIC_BILLING_ENABLED`, `NEXT_PUBLIC_ENABLE_LIVE_CAMERA` | exactly `false` | unset, `true`, `1` |
| `ATHLETE_HOUZE_REPORTING_MODE` | `off` | unset, `canary` without `P3_REPORTING_APPROVAL=houze_and_vanta_isolation_approved` |
| `ATHLETE_HOUZE_REPORT_URL`, `ATHLETE_HOUZE_REPORT_HMAC_SECRET`, `ATHLETE_HOUZE_REPORT_CANARY_*` | Leave unset in P3A | production or legacy Houze hosts even while reporting is off; any path other than `/api/app-reports`; an HMAC whose fingerprint differs from the Houze preview's |

Reporting stays **off** until both previews have passed stage 2 and the founder records the approval. Billing, demo, and live camera stay off for all of P3.

## 5. Non-production database rehearsal and empty-data isolation

### Rehearsal run in P3A (local only)

The target was a disposable PostgreSQL 16 server on `127.0.0.1:55433` inside this VM. Full log: `/opt/cursor/artifacts/p3a-empty-db-rehearsal.log`.

- Plain `drizzle-orm` migrate of `0000`–`0038` onto an empty database fails at `0003` (`autopilot_actions.status … cannot be cast automatically to type action_status`). That is the historical reason the legacy script uses push. P3 keeps the push-plus-stamp method and removes the wipe.
- `p3-empty-db-prepare.ts` refused: the production pooler, the production direct host, the frozen `ep-spring-base-atxgcqmq` host, a Supabase database host, an unnamed pooled Neon endpoint, `--p3-env-file=.env.local`, `--p3-env-file=.env.preview.local`, a loopback database with one synthetic row (the row was still present afterwards), and a second run on the prepared database.
- On an empty loopback database: a read-only identity proof (`transaction_read_only=on`, 0 tables, 0 enums, no `drizzle` schema), then push, the `0015` catalog seed, and 39 journal stamps through `0038_unified_operating_system`. Verified 135 public tables, 16 catalog attributes, 8 graph domains, and 0 rows in `athletes`, `users`, `consent_records`, `athlete_user_relationships`, `athlete_external_identities`, `app_reports`.

Known divergence: push creates the `users.clerk_subject` unique constraint, while migration `0018` creates a partial unique index of the same name. Behavior is the same for non-null values. Data backfills in `0003`, `0009`, `0012`, `0028`, `0029`, and `0032` are no-ops on an empty database.

### P3 Neon procedure (BLOCKED: needs a founder-created empty database)

1. The founder creates a new empty database (section 9, action N1). Never branch from `beta-preview/main` or production: a Neon branch copies its parent's rows.
2. In `.env.p3.rehearsal.local` (gitignored), set the **direct** host `DATABASE_URL`, `P3_NEON_ENDPOINT_ID`, `P3_DATABASE_ASSERTION=confirmed_empty_p3_disposable`.
3. `npx tsx scripts/p3-empty-db-prepare.ts --target=p3-neon-schema --p3-env-file=.env.p3.rehearsal.local --proof-only`. This is read-only. Record the database name, server version, and `user tables: 0`.
4. Stop if any table, enum, or `drizzle` schema exists. Do not wipe it. Ask for a new database.
5. Run the same command without `--proof-only`. Expect `P3_EMPTY_DB_PREPARE_OK`.
6. Put the **pooled** host of the same endpoint in Vercel `DATABASE_URL`.

### Empty-data isolation checklist (before the first synthetic sign-in)

- [ ] `user tables: 0` recorded from the read-only proof on the new endpoint
- [ ] Post-prepare counts: 0 athletes, users, consent records, relationships, external identities, app reports
- [ ] No `pg_dump`, `COPY`, or branch from any frozen endpoint was used to create it
- [ ] `PRODUCTION_DATABASE_HOST_FINGERPRINT` set; preflight PASS on the private file
- [ ] Hosted `/api/healthz` shows `dbConfigured` and `dbReachable` true, with `appMode=preview`
- [ ] Every athlete created afterwards is a synthetic Clerk test identity created during stage 3

## 6. Playwright and CI

- Required P3 run: `AH_AUTHENTICATED_ACCEPTANCE=required AH_P3_ACCEPTANCE=required PLAYWRIGHT_BASE_URL=<exact alias> VERCEL_AUTOMATION_BYPASS_SECRET=*** P3_EXPECTED_RELEASE_SHA=<40 hex> npx playwright test`, from private CI or the founder's shell.
- The automation bypass is created under Vercel project → Settings → Deployment Protection → Protection Bypass for Automation. Store it only as a CI secret. Do not disable Vercel Authentication.
- **A skip is NOT RUN.** Without credentials, `clerk-setup` reports `1 skipped` and Playwright exits 0 (`/opt/cursor/artifacts/p3a-playwright-gates.log`). A P3 result counts only when the run used `AH_AUTHENTICATED_ACCEPTANCE=required` and reported zero skipped tests.
- Before any browser starts, `AH_P3_ACCEPTANCE=required` refuses: a missing target, `https://athletehouze.com`, a missing bypass secret, and a short SHA. All four were verified in the same log.
- The local Clerk-file guard checks the operator's file. It cannot see the hosted preview's database. The hosted database is proven only by stage 2.

## 7. Operational and legal signoff (blank until real)

Do not fill these from this document, from a template, or from a guess. Each needs a real founder action with its own timestamp.

| Item | Value | Recorded by / at |
| --- | --- | --- |
| Privacy text version actually served on the P3 preview | | |
| Terms text version actually served | | |
| SHA-256 of the served privacy body | | |
| SHA-256 of the served terms body | | |
| `LEGAL_APPROVED_AT` / `LEGAL_APPROVED_BY` | | |
| `LEGAL_DOCUMENTS_EFFECTIVE_AT` (not in the future) | | |
| Guardian-consent procedure for a minor synthetic athlete reviewed | | |
| Named support operator for the preview | | |
| Coach review capacity (1 coach, rostered athletes only) accepted | | |
| Billing confirmed off; no refund obligation | | |
| Approval to switch Vanta reporting to `canary` (after stage 2 on both apps) | | |
| Approval to set `AUTHENTICATED_WORKFLOW_READY=true` on the P3 branch | | |

## 8. Separate gates that P3A does not touch

- **Vanta issue #18:** the 11 legacy roles follow `Vanta docs/release/p3-issue-18-operator-checklist.md`, one user at a time, from a server-controlled source. No automatic grants, no bulk SQL, no copying `user_metadata.role`. P3 synthetic users are not legacy accounts and do not close #18.
- **Production/main reconciliation:** `p3-production-main-reconciliation.md` stays its own audited release gate. Production `be7e9a56` and main `13e4a65` share no merge base. No force-push, no overwrite. NIL recruiting work and migrations `0039`–`0042` stay on their historical branches and are neither deleted nor applied.

## 9. Founder actions (minimal, in order)

Every cost is account-specific and must be confirmed in the dashboard before clicking. P3A did not read billing pages.

| # | Action | Account | Cost note |
| --- | --- | --- | --- |
| F1 | Approve P3A for push (both repos), so that Vercel builds the guarded heads | GitHub | none |
| C1 | In the existing Clerk application, confirm or create the **development** instance. Copy `pk_test_`/`sk_test_` privately and create 5 test users (section in the staged checklist). Optionally verify that the older-branch Clerk key decodes to `*.clerk.accounts.dev`. | Clerk | Development instances are normally free; confirm on the current plan. |
| N1 | Create one **empty** Neon database for P3. Prefer a new project, or a schema-only or empty root branch, in the founder account. Not a child of `beta-preview/main` or production. | Neon | Depends on the current Neon plan's project, branch, and compute-hour limits. Confirm before creating. |
| S1 | Vanta needs one new Supabase project. Org Velox is on Free and already has two active projects (Vanta and GameSpeed). Supabase Free normally allows two active free projects, so a third active project may need a paid org plan. Do not pause either production project. Do not reactivate a paused project. **This is the one likely recurring-cost decision.** If declined, Vanta hosted acceptance stays BLOCKED, and only the Houze half can proceed with reporting off. | Supabase | Confirm the quota and price in the Velox org billing page. |
| H1 | Generate one fresh HMAC locally. Keep it for Houze `APP_REPORT_HMAC_SECRET` now and Vanta later. | local | none |
| V1 | Enter the section 3 and section 4 variables, branch-scoped, after `scripts/p3-preview-preflight.ts` / `.mjs` PASS on the private files | Vercel | Branch-scoped variables carry no charge on Pro. Confirm. |
| V2 | Create the Protection Bypass for Automation secret on each project. Store it as a private CI secret. | Vercel + GitHub | Confirm it is included on Pro. Private-repo Actions minutes count against the GitHub plan. |
| L1 | Record the section 7 legal values from a real approval | — | none |
| R1 | Explicitly approve redeploying the two P3 branch previews | Vercel | Preview builds count toward Pro build usage. |

## 10. Test status

| Step | Status |
| --- | --- |
| P3A Houze isolation unit tests (47) and existing deployment tests | PASS (local) |
| P3A Vanta isolation unit tests (38) | PASS (local) |
| Houze and Vanta preflight CLIs on synthetic files | PASS/FAIL as expected (local) |
| Empty-database rehearsal on loopback PostgreSQL 16 | PASS (local) |
| Playwright P3 target gate and required-credential gate | PASS (local, no browser) |
| P3 Neon read-only identity proof | BLOCKED (N1) |
| Hosted `/api/healthz` and `/api/launch/status` contract | BLOCKED (F1, V1, R1) |
| Staged browser acceptance, stages 3–7 | NOT RUN (`p3a-staged-browser-acceptance.md`) |
| Vanta reporting canary | BLOCKED (both stage 2, approval) |
| Release score | 57/100, NO-GO |

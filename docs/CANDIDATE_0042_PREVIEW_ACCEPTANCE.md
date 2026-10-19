# Candidate 0042 — Preview acceptance plan

This plan prepares the branch `cursor/unified-athlete-houze-ux-20261018` for an isolated P3 QA acceptance run. It does not authorize that run.

The football-beta preview project `broad-smoke-50912630` is archived. The acceptance database is Neon project `empty-mountain-92760238`, branch `br-snowy-mountain-b8n7w79a`, database `athlete_houze_p3_qa`. The founder report for that database is 0 users, 0 athletes, and 39 wall-clock journal rows, which is journal head `0038_unified_operating_system`. This workspace has not connected to it.

`scripts/p3-qa-upgrade.mts` is the only command that can later inspect or apply `0039`–`0042` there. Apply stays closed unless `P3_QA_UPGRADE_APPLY_AUTHORIZATION` is supplied for that command, the host is the direct unpooled Neon endpoint, and the connected database still matches the empty 39-row report. A partial schema, a populated database, or a plan other than `apply` does not write. `scripts/plan-candidate-upgrade.mts` refuses this database. `drizzle-kit migrate` remains unused.

Do not push, deploy, open a pull request, change a hosted schema, provision external users, merge, activate billing, or read production athlete data from this document.

## Candidate

| Item | Value |
|------|--------|
| Journal head | `0042_additional_sport_catalog` |
| Upgrade files | `0039` athlete-scoped research, `0040` additional sports, `0041` explicit primary sport, `0042` catalog check |
| Planner | `src/lib/ops/candidate-schema-upgrade.ts` |
| Read-only command | `npx tsx scripts/plan-candidate-upgrade.mts` |
| Local disposable proof | `npx tsx scripts/rehearse-candidate-upgrade.mts` |

`drizzle-kit migrate` is the wrong tool for an existing database. Drizzle applies a file only when the newest `drizzle.__drizzle_migrations.created_at` is older than the file's journal `when`. Hosted stampers wrote `Date.now()`, which is newer than `0039`–`0042`, so those files are skipped even though the schema does not contain them. The guarded planner classifies schema objects and the current file hash instead.

The planner does not rewrite historical journal rows, delete data, or bootstrap a database that already has schema and an empty journal.

## Existing resources are not cleared

| Resource | Recorded identity | Suitability for this candidate |
|----------|-------------------|--------------------------------|
| Archived Neon preview | Project `broad-smoke-50912630`, database `athlete_houze_football_beta_preview` | Archived. The upgrade gate refuses it. |
| P3 QA database | Project `empty-mountain-92760238`, branch `br-snowy-mountain-b8n7w79a`, database `athlete_houze_p3_qa` | Reported empty, with 39 wall-clock journal rows. Not read from this workspace. Suitable only after `scripts/p3-qa-upgrade.mts --read-schema` confirms that report. |
| Preview runtime | Cloudflare Worker `athlete-houze-football-beta-preview` (`wrangler.preview.jsonc`), `beta.athletehouze.com` | Not a verified deployment of this commit. Docs still describe an older journal head. |
| Vercel Preview | Development variable names in the Playwright bypass helper and Clerk testing example | Not cleared. No Vercel project config or `VERCEL_TOKEN` was available to prove a preview of this commit. |
| Production | Host family `ep-rough-shadow-adoal8x9`, database `neondb` | Out of scope. The planner refuses it for both inspect and apply. |

A database still at `0018` fails the `0039`–`0042` prerequisites (`athletes.primary_sport` and the college-research tables). The runner refuses that shape. It does not chain `0019`–`0038` by itself. Bringing an `0018` database forward requires those earlier guarded scripts after a separate authorization, then this planner.

A database that already has the `0038` prerequisites, with `0039`–`0042` objects absent, is an apply plan even when the journal stamps use a wall clock. A partial `0039` is a refusal. A complete `0042` schema is a skip, including when the stored hash differs from the current file.

## Access gate

`decideUpgradeAccess` is the classification. `scripts/plan-candidate-upgrade.mts` never applies SQL and does not load env files.

| Target | Inspect | Apply |
|--------|---------|-------|
| No connection string | Closed. Exit 2. Schema was not read. | Closed |
| Production host or database `neondb` | Closed | Closed |
| Preview host family, preview database, no `PREVIEW_DATABASE_ASSERTION=confirmed_non_production` | Closed | Closed |
| Attested preview, including the pooler | Open for a later `--read-schema` | Closed |
| Attested direct host `ep-spring-base-atxgcqmq.c-9.us-east-1.aws.neon.tech`, unpooled, and `PREVIEW_UPGRADE_APPLY_AUTHORIZATION=authorized_isolated_preview_0042` | Open | Decision only. The plan command still does not write. The local rehearsal command still refuses every `neon.tech` host. |
| Local socket, localhost, or loopback | Open | Only the disposable local rehearsal, which refuses `--database-url` |

`--read-schema` is the only path that opens a connection, and only after the decision allows inspect. Exit 0 means the schema was read and the plan is `skip` or `apply`. Exit 4 means the schema was read and the plan is `refuse`. Exit 2 means no schema was read.

## Acceptance matrix

These journeys need authenticated, isolated browser sessions and persisted data. Unit tests and mocked authentication do not count. With Clerk testing credentials and a preview of this commit absent, every required journey is blocked.

| Journey | Personas and sports | Status |
|---------|---------------------|--------|
| New athlete setup | Football, basketball, volleyball, soccer, track and field | Blocked |
| Returning athlete session | Same athletes, second session | Blocked |
| Guardian manages two athletes | Guardian plus two of the athletes | Blocked |
| Authorized coach permissions | Coach granted by an athlete or guardian | Blocked |
| Graph measurements and history | Persisted measurements on the active athlete | Blocked |
| FitMap save and comparison | Athlete-scoped FitMap, no cross-athlete leakage | Blocked |
| Recruiting Board create and resume | Football board stays football-specific | Blocked |
| Message Studio draft and copy | Draft only, no sent-mail claim | Blocked |
| Autopilot completion | Human-reviewed completion | Blocked |
| Consent withdrawal and revoked access | Withdrawn consent removes access | Blocked |
| Switching athletes | Guardian switch keeps data on the selected athlete | Blocked |
| Offline retry | Failed write retries without duplicating | Blocked |
| Mobile and desktop navigation | 375, 390, 768, and 1440 | Blocked |
| Cross-source evidence in Intelligence | GameSpeed, Vanta, and NIL Roster deliveries rendered on the receiving athlete | Blocked |

## Ecosystem exchange

| Source | Required proof | Status |
|--------|----------------|--------|
| GameSpeed | Permitted practice or reaction evidence on the correct athlete Graph. Not verified merit. | Blocked. No permitted sender. |
| Vanta | Movement evidence with its real review status. No blended athleticism score. | Blocked. No permitted sender. |
| NIL Roster | Consented pairing and opportunity events. No income promise and no email pairing. | Blocked. No permitted sender. |
| Secrets of Athleticism | Completion-only handoff, separate from the connected registry. | Blocked. Not a connected source. |
| NIL Base | Stays Planned until its approved integration exists. | Planned |

A local synthetic ingest can show that the receiver rejects a false Connected status. It does not make any source Connected.

## After a separate authorization

1. Put the isolated preview credentials in gitignored `.env.preview.local`.
2. Run `npx tsx scripts/plan-candidate-upgrade.mts --read-schema` with `DATABASE_URL_UNPOOLED` and `PREVIEW_DATABASE_ASSERTION=confirmed_non_production`.
3. If the plan is `refuse`, stop. Do not repair a partial schema and do not run `drizzle-kit migrate`.
4. If the plan is `apply`, apply only through the guarded runner on the direct unpooled host, with the separate authorization value. This plan command will still refuse `--apply`.
5. Deploy an isolated preview of this commit and create synthetic athlete, guardian, and coach sessions.
6. Run the matrix above in the browser. Record passed, failed, blocked, and skipped counts from that run.

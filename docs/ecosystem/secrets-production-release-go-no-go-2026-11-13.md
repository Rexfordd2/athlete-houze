# Secrets of Athleticism — production release GO/NO-GO packet (2026-11-13)

**Decision today: NO-GO.** The release candidate is prepared and tested locally, but production version 25's source is unknown. No production secret, setting, or deployment was changed.

Controlling founder decision: [GitHub issue #62](https://github.com/Rexfordd2/athlete-houze/issues/62), **AH-POL-2026-11-13-01**. Review the rights of each publicly served PDF before choosing whether to restrict distribution. No blanket restriction or removal is approved. Public distribution settings stay unchanged. This packet does not authorize removal.

## Identities

| Item | Value |
| --- | --- |
| Production Sites project | `appgprj_6a91af84ef808191a28ec15d3792b328` (`https://secrets.athletehouze.com`) |
| Production deployment | Version 25 — **source SHA unknown** |
| Last production source on record | Version 20, `e28ac496fe02e9cf9e487c3e5ccea802d05d0281` (deployed); version 22, `ee39c731…` (saved, not deployed) |
| Accepted staging source | `bd437c8f723008c9be048c02a6b05a5e662de5b8` (staging project `appgprj_6aded82b…`) |
| Release candidate | `8957044` on local branch `rc/secrets-production-from-bd437c8` in `secrets-staging-src` (not pushed) |

The staging repository has rebuilt history, so production commits are not present in it. Comparison with version 25 must be done file-by-file from a production source export.

## Source audit status: BLOCKED

Cursor has no Sites access: the stored Sites git token is invalid or expired (HTTP 403) for both projects. The version 25 SHA and binding inventory must come from an authenticated Sites session (task below).

## Release candidate (`8957044`, 6 files, +2 −136)

| Change | Why |
| --- | --- |
| `.openai/hosting.json` `project_id` → production | As accepted, a deploy would target staging |
| Remove `worker/staging-bootstrap.ts` and its wiring in `worker/index.ts` | Staging-only gate |
| Remove `tests/staging-bootstrap.test.mjs` | Tests the removed gate |
| Remove `app/api/staging-verification/route.ts` | Skips Clerk, uses an admin action, writes D1/R2, calls Clerk and OpenAI |
| Add `IncompleteModelOutput` to the chat test's model mock | Stale mock made the suite red at `bd437c8` |

Local verification: 46/46 Node-only tests pass (Signal hardening, reconstruction, migration repeat, Houze learning, Houze preview bypass). TypeScript reports only missing Cloudflare runtime types that the Sites build generates (same at `bd437c8`). The full `npm test` runs a build and was not run, to avoid loading local env files. Build from a clean checkout: an ignored `.dev.vars.production` exists in the working directory.

## Release-critical review of the candidate

| Area | Status | Finding |
| --- | --- | --- |
| Authentication | OK | Every private route verifies a Clerk bearer token with `authorizedParties` = `APP_ORIGIN`; production origin requires `pk_live_`. Admin allowlist fails closed. |
| Guardian and age | RISK | Under-13 rejected server-side; teens need a guardian attestation. Age is self-attested and editable; coach-review links can be claimed by any signed-in account. |
| Private-data isolation | OK | All private D1 queries are owner-scoped. Body diary, chat session, and Signal data encrypted. No account-deletion path. |
| Video storage | OK | R2 objects only stream through owner- or reviewer-checked routes with `private, no-store`; 20 MB, MP4/WebM/QuickTime with magic-byte check; 30 per user. |
| OpenAI runtime | OK | Responses API, `store:false`, strict JSON schema, 45 s timeout, gated by `SECRETS_CHAT_ENABLED`, rate limited. Model from `SECRETS_CHAT_MODEL`. |
| Signed consented reporting to Athlete Houze | OK | HMAC-SHA256 with timestamp; explicit athlete consent; only linked, passed attempts; manual redirects; "unresolved" receipt stops sharing. Preview bypass is never sent to `athletehouze.com`; it allows any `*.vercel.app` host, so `HOUZE_PREVIEW_PROTECTION_BYPASS` must be unset in production. |
| Secret isolation | OK | No secrets in tracked files or history; only the Clerk publishable key and origin reach the client. Staging/production key separation is operational, not enforced in code. |
| Rollback | OK, production DB state unverified | Kill switches: `SECRETS_CHAT_ENABLED`, `SIGNAL_ENABLED`, `HOUZE_SHARING_ENABLED`. Migrations 0000–0009 are additive only. Whether production has 0004–0009 applied is unknown. No D1/R2 backup operation is exposed by Sites. |

## Release blockers

1. **Version 25 source unknown.** Need its SHA and source export to confirm the candidate does not drop production-only changes.
2. **Public copyrighted PDFs.** `public/evidence/` serves 26 PDFs (230 MB), mostly full commercial books, to anyone without sign-in. Issue #62 requires a per-file rights review before any restriction. Do not remove the files or edit `lib/evidence-pdfs.json` under this packet.
3. **Production backup and recovery evidence.** No supported D1/R2 backup or restore is available; record what recovery exists before deploying.
4. **Production migration state.** Confirm which migrations version 25's database has applied.
5. **Production environment inventory (names only).** Must be present: `APP_ORIGIN=https://secrets.athletehouze.com`, `pk_live_`/`sk_live_` Clerk keys, existing production encryption keys (`CHAT_SESSION_ENCRYPTION_KEY`, `BODY_DIARY_ENCRYPTION_KEY`, `SIGNAL_ENCRYPTION_KEY` and key ID), production `SIGNAL_ADMIN_USER_IDS`, `HOUZE_SOURCE_ENVIRONMENT=production`, production `ATHLETE_HOUZE_REPORT_URL`. Must be absent: `STAGING_BOOTSTRAP_ENABLED`, `STAGING_VERIFICATION_ENABLED`, `HOUZE_PREVIEW_PROTECTION_BYPASS`.
6. **Hosted acceptance of the Houze sharing path** against the production Athlete Houze receiver has not been run.

## GO criteria

All must be true, then the founder separately approves the deploy:

- [ ] Version 25 SHA and export recorded; candidate diff against version 25 reviewed and contains only expected changes.
- [ ] Per-file PDF rights review recorded. Distribution stays unchanged until a later founder decision. Issue #62 does not approve removal.
- [ ] Backup/recovery evidence recorded; migration state confirmed.
- [ ] Environment names verified (no values shared).
- [ ] Clean-checkout build passes the full suite.
- [ ] Deploy with `SIGNAL_ENABLED=false` and `HOUZE_SHARING_ENABLED=false`, smoke-test sign-in, chat, video upload/playback, then enable features one at a time.

**Rollback:** redeploy version 25 in Sites. Rollback-by-disable for chat, Signal, and Houze sharing through their flags. Migrations are additive, so the previous version runs on the same database.

## Task for ChatGPT Work (authenticated Sites browser)

> Read-only. Do not deploy, redeploy, change settings, reveal secret values, or export athlete data.
>
> 1. Open Sites project `appgprj_6a91af84ef808191a28ec15d3792b328` (Secrets of Athleticism, `https://secrets.athletehouze.com`).
> 2. In version history, record for **version 25**: the source commit SHA, created and deployed times, deployed environment revision, and who deployed it. Also record the latest saved version and whether it differs from the deployed one.
> 3. List environment variable and secret **names only** for the deployed environment revision, marking each as secret or plain. For plain flags (`SECRETS_CHAT_ENABLED`, `SIGNAL_ENABLED`, `HOUZE_SHARING_ENABLED`, `HOUZE_SOURCE_ENVIRONMENT`, `APP_ORIGIN`, `STAGING_*`) record the value. Confirm whether `HOUZE_PREVIEW_PROTECTION_BYPASS` exists.
> 4. List D1 and R2 binding names and the D1 table list (names only, no rows). Record whether migrations `0004`–`0009` tables exist.
> 5. Record any backup, export, or restore option Sites shows for D1 and R2.
> 6. Export the version 25 **source** (code only, no environment) as a zip or git bundle, and record its SHA-256.
> 7. Report everything as a table. Do not paste any secret value.

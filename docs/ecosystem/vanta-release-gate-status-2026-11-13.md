# Vanta — release gate status (2026-11-13)

**VANTA PRODUCTION: NO-GO.** Read-only verification only. No credential, DNS, data, or deployment was changed. Counts come from existing evidence; no production rows or videos were read.

Controlling founder decisions are [GitHub issue #62](https://github.com/Rexfordd2/athlete-houze/issues/62). This packet does not create a second policy.

- **AH-POL-2026-11-13-02:** leave public Vanta beta access unchanged. Do not add a launch hold, DNS change, alias change, or access restriction from this packet.
- Preserve the reported accounts and private videos. Retention periods remain pending counsel.

Where this differs from earlier assumptions: Vanta is hosted on **Vercel** (project `vanta`), not Cloudflare. Cloudflare only hosts `athletehouze.com` DNS. The launch hold is a Vercel route (`vanta-launch-hold`). It does not cover `vanta-beta.vercel.app`, and issue #62 forbids extending it during this audit.

## Current state

| Item | Value |
| --- | --- |
| Live app | `https://vanta-beta.vercel.app`, public, `appVersion f5e2b4029c9c…` (`origin/main`), legacy Supabase email/password page, no Clerk. Production Supabase project `puwjpnmlfwaxtrjtxxsj` is `INACTIVE` |
| Release branch | `release/vanta-clerk-clean-slate` at `7cd8165` (legacy write freeze), matches origin |
| Last gate packet | `docs/clerk-clean-slate/06-release-checkpoint.md` (2026-11-06): NO-GO, legacy reset not executed |
| Accepted preview | `7feef642` — 13/13 hosted tests on the isolated preview database |

## Verification results

| Check | Status | Evidence |
| --- | --- | --- |
| Supabase recovery | **FAIL** | Rechecked 2026-11-13: project `INACTIVE`; `supabase backups list` still shows PITR off, an empty backup list, and WAL-G enabled. The 2026-11-04 encrypted local copy matches its recorded SHA-256 hashes and was not decrypted. It is database-only. The 110 private videos (655 MB) have **no backup**. |
| Clerk production integration | **FAIL** | Live app has no Clerk. Design uses the shared Athlete Houze production instance (`clerk.athletehouze.com`, confirmed production type); a dedicated `vanta-production` secret key was absent as of 2026-11-06. |
| Third-party authorization | **PASS** in code / **UNVERIFIED** deployed | Supabase service role is server-only; Houze reporter is HMAC-signed and limited to a canary athlete; no OpenAI or OAuth. Vercel production variable names not checked. |
| Athlete Houze identity continuity | **FAIL** | Houze links by pairing code keyed on the Vanta athlete UUID. The clean-slate runner refuses to apply Clerk migrations unless `auth.users` and the video buckets are empty. That requirement is in the runner, not in Supabase or Clerk. The Clerk migration also removes `auth.uid()` from policies, so it must not be applied to the populated database. A later design can keep Supabase Auth and map a verified Clerk user onto the existing profile UUID. |
| Hostname and launch hold | **FAIL**, left unchanged | Hold route `vanta-launch-hold` is still enabled, unstaged, and limited to `vanta.athletehouze.com`, which is not a project domain and has no DNS record. The only project domain is `vanta-beta.vercel.app`. `ssoProtection` is `all_except_custom_domains`; password protection is unset. Issue #62 forbids changing this. `autoAssignCustomDomains` is on, so a push to `main` publishes. |
| Accepted preview evidence | **PASS** (`7feef642`) / **UNVERIFIED** (`7cd8165`) | `7cd8165` has 13/13 local journey files but no recorded deployment or acceptance document. Live deployment ID differs from the one documented for `f5e2b40`, suggesting a redeploy after 2026-11-06. |

## Read-only recheck (2026-11-13)

Verified:

- Production deployment `dpl_2Jtt4jaGD63kBekykkCGDdvpHmWM` is Ready, created 2026-11-06 11:10 PT, and serves `f5e2b4029c9c1fa4429239edc3fd42442601a602`.
- `https://vanta-beta.vercel.app/api/health` returns HTTP 200 with that `appVersion` and no preview data binding. `demoMode` is false. The login page has email and password fields and does not load Clerk.
- The only project domain is `vanta-beta.vercel.app`. The deployment URL and `vanta-athleteledger.vercel.app` and `vanta-git-main-athleteledger.vercel.app` redirect to Vercel SSO. No bypass secret was read or sent.
- Unauthenticated `/app`, `/coach`, and `/internal` redirect to `/login`. `/demo` redirects to `/`. Analyze, invite, readiness, Spotify probe, and the rep-video pipeline reject unauthenticated calls.
- `supabase backups list` for `puwjpnmlfwaxtrjtxxsj`: PITR off, backup list empty, WAL-G enabled, region `us-east-2`. Project status `INACTIVE`. Preview project `nbwzzvqxrfsmoyzpkzua` is `ACTIVE_HEALTHY` and was not used.
- The 2026-11-04 encrypted files match the recorded SHA-256 hashes. They were not decrypted. Video bytes are not in that copy.
- Launch-hold route remains enabled for `vanta.athletehouze.com` only. That hostname has no DNS record.

Unknown:

- The pause time is not in the CLI payload. `INACTIVE` is the paused-project status; Supabase documents that only Free-plan projects pause, and a paused project can be resumed for up to one year. The organization plan field was not returned.
- Storage object URLs could not be requested from this machine because `puwjpnmlfwaxtrjtxxsj.supabase.co` did not resolve. No video list was retrieved.
- No unauthorized private-data read was demonstrated.

## Infrastructure blockers

1. No recovery for data loss: PITR off, no platform backups, no video backup.
2. The only implemented Clerk cutover deletes the 126 accounts and 110 videos; it conflicts with preservation.
3. The launch hold does not cover the live app.
4. Dedicated `vanta-production` Clerk secret key not installed; Supabase third-party auth not configured for the production issuer.
5. Legacy write freeze implemented but not active.
6. Unexplained live deployment ID; `7cd8165` acceptance unpublished.
7. `vanta.athletehouze.com` has no DNS; `vanta-canary` SERVFAIL needs a zone check.
8. Legacy SMTP sender still configured in Supabase Auth.
9. Local hygiene: `.env.local.aside-during-field` in the Vanta repo root is untracked and is not matched by the tracked env ignore rules. It was not opened and is not in this pull request. A machine-local exclude now ignores that exact filename. `git add -f` could still stage it.

## Retention status (legal, separate from engineering)

- On record: 126 Auth users, 92 profiles (5 admin, 65 athlete, 22 coach), 110 videos (655 MB), no dates of birth or guardian data, 36 users never signed in, 0 privacy requests.
- The 2026-11-05 decision not to preserve legacy records was superseded on 2026-11-06: all 126 accounts are unresolved, none approved for deletion, and the deletion approval phrase has not been requested.
- Open questions (`VANTA_ATTORNEY_REVIEW.md`, `VANTA_DATA_MAP.md`): retention and deletion periods, minor consent, contracts or legal holds, and whether missing age data blocks deletion.
- Owner: founder with counsel. Engineering preserves everything until then and does not recommend deletion.

## Plan: install the `vanta-production` Clerk credential (NOT AUTHORIZED)

1. **Instance:** existing shared Athlete Houze production instance. Create one secret key named `vanta-production`. Never reuse the Athlete Houze key or any development key.
2. **First step only:** install `CLERK_SECRET_KEY` in Vercel project `vanta`, Production environment, marked Sensitive. The live `f5e2b40` build has no Clerk code, so the key is inert until a Clerk build ships. Change nothing else.
3. **Later, with the Clerk build:** `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (`pk_live_`, public), `CLERK_ISSUER_DOMAIN=clerk.athletehouze.com`, `NEXT_PUBLIC_APP_URL=https://vanta.athletehouze.com`. Removing `SUPABASE_JWT_SECRET` needs separate approval.
4. **DNS (later, separate approval):** `vanta.athletehouze.com` DNS-only CNAME to the Vercel target. Clerk needs no new records.
5. **Identity continuity:** decide after the retention ruling. Options: keep production on legacy Supabase Auth while the hold continues, or build a verified legacy-account claim, or import users into Clerk with `external_id` = Supabase UUID. Each is new, separately approved work.
6. **Verify:** `node scripts/identity/clerk-production-config.mjs --mode check-key` reports production and `dedicated: true` and rejects the Houze and development keys; `--mode claims` prints `VERIFIED role claim`; Vercel shows the variable name only; Athlete Houze sign-in still works; Vanta health still reports `f5e2b40`.
7. **Rollback:** revoke the key in Clerk and delete the Vercel variable. No data is touched.

# Vanta — release gate status (2026-11-13)

**VANTA PRODUCTION: NO-GO.** Read-only verification only. No credential, DNS, data, or deployment was changed. Counts come from existing evidence; no production rows or videos were read.

Where this differs from earlier assumptions: Vanta is hosted on **Vercel** (project `vanta`), not Cloudflare. Cloudflare only hosts `athletehouze.com` DNS. The launch hold is a Vercel route (`vanta-launch-hold`).

## Current state

| Item | Value |
| --- | --- |
| Live app | `https://vanta-beta.vercel.app`, public, `appVersion f5e2b4029c9c…` (`origin/main`), legacy Supabase email/password login, no Clerk |
| Release branch | `release/vanta-clerk-clean-slate` at `7cd8165` (legacy write freeze), matches origin |
| Last gate packet | `docs/clerk-clean-slate/06-release-checkpoint.md` (2026-11-06): NO-GO, legacy reset not executed |
| Accepted preview | `7feef642` — 13/13 hosted tests on the isolated preview database |

## Verification results

| Check | Status | Evidence |
| --- | --- | --- |
| Supabase recovery | **FAIL** | `supabase backups list`: PITR off, zero platform backups. An encrypted local DB-only export exists and passed a scratch restore. The 110 private videos (655 MB) have **no backup**; they are protected only by a private bucket, delete-blocking triggers, and approval-gated scripts. |
| Clerk production integration | **FAIL** | Live app has no Clerk. Design uses the shared Athlete Houze production instance (`clerk.athletehouze.com`, confirmed production type); a dedicated `vanta-production` secret key was absent as of 2026-11-06. |
| Third-party authorization | **PASS** in code / **UNVERIFIED** deployed | Supabase service role is server-only; Houze reporter is HMAC-signed and limited to a canary athlete; no OpenAI or OAuth. Vercel production variable names not checked. |
| Athlete Houze identity continuity | **FAIL** | Houze links by pairing code keyed on the Vanta athlete UUID. The 126 accounts are Supabase Auth users; the Clerk design issues new IDs and its migration runner requires an empty `auth.users`. No continuity path under preservation. |
| Hostname and launch hold | **FAIL** | Hold route only matches `vanta.athletehouze.com`, which has no DNS record. `vanta-canary.athletehouze.com` returns SERVFAIL. The public app is not held. Vercel `autoAssignCustomDomains` is on, so a push to `main` publishes. |
| Accepted preview evidence | **PASS** (`7feef642`) / **UNVERIFIED** (`7cd8165`) | `7cd8165` has 13/13 local journey files but no recorded deployment or acceptance document. Live deployment ID differs from the one documented for `f5e2b40`, suggesting a redeploy after 2026-11-06. |

## Infrastructure blockers

1. No recovery for data loss: PITR off, no platform backups, no video backup.
2. The only implemented Clerk cutover deletes the 126 accounts and 110 videos; it conflicts with preservation.
3. The launch hold does not cover the live app.
4. Dedicated `vanta-production` Clerk secret key not installed; Supabase third-party auth not configured for the production issuer.
5. Legacy write freeze implemented but not active.
6. Unexplained live deployment ID; `7cd8165` acceptance unpublished.
7. `vanta.athletehouze.com` has no DNS; `vanta-canary` SERVFAIL needs a zone check.
8. Legacy SMTP sender still configured in Supabase Auth.
9. Local hygiene: `.env.local.aside-during-field` in the Vanta repo root is not gitignored (not opened). Add it to `.gitignore` before any `git add -A`.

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

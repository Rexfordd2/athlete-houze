# P3A founder prep — C1, H1, L1, authenticated tests (local only)

**No cloud provisioning.** Fill privately on the founder machine; never commit real values. Readiness **57/100, NO-GO** until hosted evidence exists.

## C1 — Clerk development instance and five synthetic users

**Goal:** Keys and identities for later Playwright runs; not for production Clerk.

1. In the Clerk dashboard, open the **development** instance (frontend API must end with `.clerk.accounts.dev`).
2. Confirm keys are **`pk_test_`** and **`sk_test_`** only. Do not copy production live keys.
3. Optional provenance check (private): decode the publishable key prefix; frontend API must not match production. Houze preflight can validate a private file without printing secrets (`npx tsx scripts/p3-preview-preflight.ts --p3-env-file=.env.p3.preview.local`).
4. Create **five** test users (password or email+password as your dev instance allows):

| Label | Role in staged acceptance | Env var (Houze) |
| --- | --- | --- |
| FA-athlete | Family A athlete | `E2E_USER_A_EMAIL` (run A) |
| FA-guardian | Family A parent | `E2E_USER_B_EMAIL` (run A) |
| FB-athlete | Family B athlete | `E2E_USER_A_EMAIL` (run B, separate env file or run) |
| FB-guardian | Family B parent | `E2E_USER_B_EMAIL` (run B) |
| Coach | Invited by FA-athlete only | `E2E_USER_C_EMAIL` |

5. Copy template to gitignored file (Athlete Houze repo):

Path: `e2e/.env.clerk.testing.local` (canonical; see `e2e/helpers/clerk-testing-env.ts`).

```bash
# e2e/.env.clerk.testing.local — gitignored, no values in git

PREVIEW_DATABASE_ASSERTION=confirmed_non_production
PRODUCTION_DATABASE_HOST_FINGERPRINT=ep-rough-shadow-adoal8x9-pooler.c-2.us-east-1.aws.neon.tech
# Loopback or approved empty P3 Neon pooled URL only — never production or ep-spring-base-atxgcqmq
DATABASE_URL=

CLERK_SECRET_KEY=
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=

# Run A (Family A)
E2E_USER_A_EMAIL=
E2E_USER_B_EMAIL=
E2E_USER_C_EMAIL=

# Required only when running hosted acceptance (later, after V1/V2/R1):
# AH_AUTHENTICATED_ACCEPTANCE=required
# AH_P3_ACCEPTANCE=required
# PLAYWRIGHT_BASE_URL=
# VERCEL_AUTOMATION_BYPASS_SECRET=
# P3_EXPECTED_RELEASE_SHA=
```

6. Local safety check (no browser): `AH_AUTHENTICATED_ACCEPTANCE=required npx playwright test --project=clerk-setup` must **fail** with missing/unsafe env until the file is complete and targets a non-production database — not skip with exit 0 unless credentials are intentionally absent and the run is not required.

**Status:** BLOCKED until founder completes C1 privately.

---

## H1 — Fresh preview HMAC (local generation)

**Goal:** One secret for Houze `APP_REPORT_HMAC_SECRET` and later Vanta `ATHLETE_HOUZE_REPORT_HMAC_SECRET`. Do not reuse production.

On the founder machine (offline OK):

```bash
openssl rand -hex 32
```

Record locally only. Set attestation in private env copy:

- `P3_HMAC_PROVENANCE=generated_fresh_for_p3_preview`

Fingerprint for cross-app match (no secret printed):

```bash
cd /path/to/athlete-houze
node -e "const {createHash}=require('crypto'); const s=process.argv[1]; console.log(createHash('sha256').update(s.trim()).digest('hex').slice(0,12));" 'PASTE_SECRET_HERE'
```

Houze and Vanta preflight scripts print the same 12-character fingerprint when the private env files are filled.

**Status:** BLOCKED until founder runs H1 locally.

---

## L1 — Legal and operational signoff (blank template)

Do **not** invent dates, hashes, or approver names. Complete only after real review of text served on the **isolated** preview.

| Field | Value (founder fills) |
| --- | --- |
| Privacy version served | |
| Terms version served | |
| `LEGAL_PRIVACY_CONTENT_HASH` (SHA-256 of served privacy body) | |
| `LEGAL_TERMS_CONTENT_HASH` (SHA-256 of served terms body) | |
| `LEGAL_APPROVED_AT` (ISO, real) | |
| `LEGAL_APPROVED_BY` | |
| `LEGAL_DOCUMENTS_EFFECTIVE_AT` (not in future) | |
| `LEGAL_APPROVAL_BASIS` | `founder_operator` |
| Guardian-consent procedure for minor synthetic athlete reviewed | yes/no + notes |
| Named support operator for preview | |
| Coach capacity (1 coach, rostered athletes only) accepted | yes/no |
| Billing confirmed off | yes/no |
| Approval to set `AUTHENTICATED_WORKFLOW_READY=true` on P3 branch | yes/no + date |
| Approval for Vanta `ATHLETE_HOUZE_REPORTING_MODE=canary` | yes/no + date |

Map to Vercel Preview vars per `docs/release/p3a-preview-manifest.md` section 3.

**Status:** BLOCKED — all rows empty until founder action.

---

## Authenticated-test preparation (local, NOT RUN hosted)

**Existing runner (reuse):** `playwright.config.ts` → `clerk.global.setup.ts` → `gateAuthenticatedAcceptance` + `enforceAuthenticatedE2ePreviewSafety` + optional `enforceP3PlaywrightTarget` when `AH_P3_ACCEPTANCE=required`.

**Staged specs (after C1 + isolated host):** `docs/release/p3a-staged-browser-acceptance.md`.

**Local checks without hosted URL:**

| Command | Expected now |
| --- | --- |
| `npx playwright test --list` | Lists tests; exit 0 |
| `npx playwright test --project=clerk-setup` | **1 skipped** if no clerk file — counts as **NOT RUN** |
| `AH_AUTHENTICATED_ACCEPTANCE=required npx playwright test --project=clerk-setup` | **Fail** naming missing preview/clerk vars |
| `AH_P3_ACCEPTANCE=required PLAYWRIGHT_BASE_URL=https://athletehouze.com … npx playwright test --list` | **Fail** (production site refused) |

**After C1 only on loopback** (optional future local E2E against `next dev` — still not hosted acceptance): requires `DATABASE_URL` loopback + test keys; does not substitute for V1/V2/R1.

**Status:** Preparation documented; hosted authenticated acceptance **NOT RUN**.

---

## Gates still after C1/H1/L1

| Gate | Notes |
| --- | --- |
| F1 | NOT APPROVED; branches local |
| N1 | Empty Neon |
| S1 | Supabase quota / new project |
| V1 / V2 | Branch-scoped Preview vars + bypass in private CI |
| R1 | Founder-approved redeploy of **isolated** previews |

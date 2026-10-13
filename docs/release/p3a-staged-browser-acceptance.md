# P3 staged browser acceptance — two families and one coach

Status: **NOT RUN.** Every stage after stage 0 is BLOCKED until the founder actions in `p3a-preview-manifest.md` section 9 are complete and the founder has explicitly approved the hosted run. Release score stays 57/100, NO-GO, until a stage below produces new end-to-end evidence.

None of the following counts as acceptance: Vercel READY, a 302 to SSO, health HTTP 200 or `ok: true`, a green GitHub Actions run with skipped tests, a fake credential, a server-rendered card in HTML, or the P2 loopback proof.

## Rules for every stage

- The runner is the existing one: `playwright.config.ts` with the `clerk-setup` project and `gateAuthenticatedAcceptance`. Set `AH_AUTHENTICATED_ACCEPTANCE=required` **and** `AH_P3_ACCEPTANCE=required`.
- A test counts only if it ran. Playwright exits 0 when tests are skipped, so read the summary: any `skipped` means that stage is NOT RUN.
- Use the Vercel automation bypass from private CI. Deployment Protection stays on.
- All identities are synthetic users in the Clerk **development** instance. No real athlete, parent, or coach. No data copied from any frozen database.
- For each stage, record the run id, the alias, the `releaseSha` read from `/api/healthz`, the UTC start time, passed/failed/skipped counts, and a screen recording path. Recordings must not show keys, invite tokens, or emails in full.

## Identities (Clerk development instance)

| Label | Role | Used as |
| --- | --- | --- |
| FA-athlete | athlete, Family A | `E2E_USER_A_EMAIL` in run A |
| FA-guardian | parent/guardian, Family A | `E2E_USER_B_EMAIL` in run A |
| FB-athlete | athlete, Family B | `E2E_USER_A_EMAIL` in run B |
| FB-guardian | parent/guardian, Family B | `E2E_USER_B_EMAIL` in run B |
| Coach | coach, invited by FA-athlete only | `E2E_USER_C_EMAIL` in both runs |

Each family run uses its own `e2e/.env.clerk.testing.local` copy and a fresh browser profile. If a synthetic athlete is marked as a minor, the guardian invitation and consent must exist before any report is linked.

## Stage 0 — local guards (DONE in P3A)

- [x] Houze `src/lib/deployment/p3-preview-isolation.test.ts`, 47 synthetic negative cases — PASS
- [x] Vanta `src/tests/p3-preview-isolation.test.ts`, 38 cases — PASS
- [x] Empty-database rehearsal on loopback PostgreSQL — PASS (`/opt/cursor/artifacts/p3a-empty-db-rehearsal.log`)
- [x] Playwright refuses a missing or production P3 target before any browser starts — PASS (`/opt/cursor/artifacts/p3a-playwright-gates.log`)

## Stage 1 — isolated resources and variables (BLOCKED: C1, N1, S1, H1, V1)

- [ ] Houze `npx tsx scripts/p3-preview-preflight.ts` → `P3_PREFLIGHT_PASS` on the private file
- [ ] Vanta `node scripts/p3-preview-preflight.mjs` → `P3_PREFLIGHT_PASS`, reporting mode `off`
- [ ] P3 Neon read-only proof shows `user tables: 0`, then `P3_EMPTY_DB_PREPARE_OK`
- [ ] New Supabase project has the Vanta migrations, including trusted `app_metadata.role` and the coach-publish guard, applied to that project only

## Stage 2 — unauthenticated hosted contract (BLOCKED: F1, V2, R1)

- [ ] Houze `npx tsx scripts/p3-preview-preflight.ts --hosted` → `appMode=preview`, `dbConfigured` and `dbReachable` true, `releaseSha` equals `P3_EXPECTED_RELEASE_SHA`, `legalConfiguration.ready`, `authenticatedWorkflowReady`, and `launchReady` all true
- [ ] Vanta `node scripts/p3-preview-preflight.mjs --hosted` → `supabaseProjectHost` is the new project, demo mode explicitly false, `billing.status=disabled`, `configuredAppOrigin` is the P3 alias
- [ ] The same two URLs without the bypass header still return HTTP 302 to Vercel SSO

## Stage 3 — sign-in and setup, per family (NOT RUN)

Specs: `e2e/clerk.global.setup.ts`, `e2e/canonical-setup.spec.ts`, `e2e/sign-up-onboarding.spec.ts`.

- [ ] Run A and run B: each athlete completes canonical Setup through the form, with consent boxes checked from the served notice
- [ ] A returning athlete is not asked to recreate the profile

## Stage 4 — family workflow and refresh (NOT RUN)

Specs: `e2e/retained-tools/parent-invitation.spec.ts`, `e2e/retained-tools/coach-invitation.spec.ts` (run A only), `e2e/retained-tools/graph-passport.spec.ts`, `e2e/retained-tools/home-board-fitmap.spec.ts`, `e2e/retained-tools/autopilot-next-step.spec.ts`, `e2e/user-a-ownership.spec.ts`, `e2e/user-a-pass3-restart.spec.ts`.

- [ ] The guardian accepts the invitation, and the active athlete switches to that family
- [ ] A Graph measurement and an identity edit persist into a **new browser context** (refresh across sessions)
- [ ] One next action is shown, with its evidence source and time
- [ ] The coach lands on a usable screen, verifies only what the role allows, and sees no family detail

## Stage 5 — negative identity permissions (NOT RUN)

Specs: `e2e/user-b-denial.spec.ts` (run with A = FA-athlete and B = FB-athlete, then B = FB-guardian), `e2e/message-studio.spec.ts` (cross-user API denied).

- [ ] Family B cannot discover or read Family A's board: 404, with no `claimToken`, `clerkSubject`, SQL, or stack text in the body
- [ ] The coach opening FB-athlete gets the same existence-hiding denial as a stranger. **No hosted spec yet.** Manual step with a recording; the coach-invitation spec covers only the coach's ceiling inside Family A.
- [ ] Signed-out access to `/dashboard/*` and `/api/app-reports` redirects or returns `Unauthorized`

## Stage 6 — signed reports, consent revoke, source timestamps (BLOCKED: both apps at stage 2, plus written approval to set Vanta `ATHLETE_HOUZE_REPORTING_MODE=canary`)

Logic is covered locally by `src/lib/ecosystem-handoff/vanta-signed-ingest.integration.test.ts` (loopback only). **No hosted spec exists.** Write it after stage 2 passes, against the real alias, so that it is not authored blind.

- [ ] A Vanta canary report for FA-athlete's connected identity is accepted by the P3 Houze `/api/app-reports`
- [ ] After a browser refresh, FA-athlete's Houze record shows the report, with the Vanta connection label and a source timestamp read from the persisted row (not the render time)
- [ ] Replaying the same signed request is rejected; a tampered body is rejected
- [ ] FB-athlete and FB-guardian cannot see FA-athlete's reports
- [ ] FA-athlete withdraws consent. The external identity becomes disconnected, the next signed report is quarantined as unresolved, and already-accepted rows are not rewritten
- [ ] The Vanta movement result stays "needs review". The current clip is ungraded, and no score gain is claimed.

## Stage 7 — evidence package and decision (NOT RUN)

- [ ] Both family runs report 0 failed, 0 skipped
- [ ] Recordings for stages 4–6 and the manual coach-denial step
- [ ] `releaseSha` is the same in stage 2 and in every run
- [ ] Signoff table in `p3a-preview-manifest.md` section 7 completed from real approvals
- [ ] Score re-graded only from this package. Until then: 57/100, NO-GO.

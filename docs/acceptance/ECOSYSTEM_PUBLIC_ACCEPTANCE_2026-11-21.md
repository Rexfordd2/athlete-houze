# Ecosystem Public Acceptance — 2026-11-21

**Scope:** signed-out public experience of Athlete Houze, NIL Roster (production and beta), and the companion destinations linked from Athlete Houze.
**Window:** 2026-11-21, 3:44 PM – 4:15 PM PST (23:44 – 00:15 UTC).
**Method:** headless Chromium driven by Playwright 1.61.1, plus one headed run recorded on screen for the new-tab links, and `curl` for headers, redirect chains, and JSON bodies. Every browser context logged console errors, page errors, failed requests, responses of 400 or above, and every non-GET request. As a safety guard, the harness aborted any non-GET request to a first-party host. Cloudflare `/cdn-cgi/rum` analytics beacons were allowed through and logged.
**Data safety:** no form was submitted on any production site, no account was created, and no production database, DNS record, credential, auth setting, payment setting, or Vercel/Cloudflare setting was touched. The returning-visitor test in Mission B set a flag only in the test browser's own `localStorage`.

Evidence lives in [`evidence/2026-11-21/`](evidence/2026-11-21/). Screenshots are downscaled JPEGs, and the network summary has query strings, UUIDs, hashed asset names, and challenge tokens removed.

## Baselines rechecked

| Item | Prompt baseline | Observed now | Result |
| --- | --- | --- | --- |
| Athlete Houze `main` | `fa62b98c1ca3661e2b5bace936cdbddc5b4ffee8` | `origin/main` is still `fa62b98…`. Live `/api/healthz` reports `releaseSha: fa62b98c1ca3661e2b5bace936cdbddc5b4ffee8`. | Unchanged |
| Athlete Houze Cloudflare Worker version | `737c3246-0884-45f5-8bbf-227224db223f` | Not verifiable. There are no Cloudflare API credentials in this environment, and the GitHub deployments API returns 403 for this repo. The live release SHA comes from `/api/healthz` instead. | BLOCKED |
| NIL Roster merge (`Rexfordd2/nil-biz-matcher`) | `c44ef77558ea77849ff72c56fc007a1a5315c08d` | `origin/main` is still `c44ef77…` (PR #25, merged 3:06 PM PST). | Unchanged |
| NIL Roster production deployment | `dpl_BsJdijmj6GxjEs6k8YRTgsbA3WRE` | Vercel commit status `athlete-ledger`: success, ".../athlete-ledger/BsJdijmj6GxjEs6k8YRTgsbA3WRE". GitHub deployment 7970729931 for `c44ef77` reports `success`. No newer production deployment exists. | Unchanged |
| NIL Roster beta deployment | `dpl_9GKozkuMLpTaPhYZQUwPyTPv9VE3` | Vercel commit status `athlete-ledger-beta`: success, ".../athlete-ledger-beta/9GKozkuMLpTaPhYZQUwPyTPv9VE3". GitHub deployment 7970730646 for `c44ef77` reports `success`. | Unchanged |
| Vanta | — | `origin/main` is `f5e2b4029c9c1fa4429239edc3fd42442601a602`. Live `/api/health` reports `appVersion` `f5e2b40…`. | Matches |
| GameSpeed | — | `origin/master` is `fe1ad7fd536c79668fc0f757b2d0af5e97188962`. The latest Production deployment record is for the same SHA (2026-08-26 9:26 PM PDT). | Matches |
| NIL Base | — | `origin/main` is `7ff33b5ca0dcc5855bb616a20abc7e980c1f4ee2` (2026-04-01). The deployed commit can't be determined: there is no deployment record or version endpoint. | Unknown |
| Secrets of Athleticism | — | No repository in this workspace. Served by Cloudflare. | Unknown |

The deployment state comes from the statuses Vercel posts to GitHub ("Deployment has completed"). The Vercel dashboard was not accessed, because no Vercel token or Trusted Source is available here, and Deployment Protection was not changed. Both live NIL Roster bundles embed build ID `c44ef77`. Details: [`deployment-records.txt`](evidence/2026-11-21/deployment-records.txt).

## `/api/healthz` (full payload)

`GET https://athletehouze.com/api/healthz` returned HTTP 200. Highlights:

- `ok: true`, `status: "healthy"`, `appMode: "production"`.
- `dbConfigured: true` and **`dbReachable: true`**.
- **`authenticatedWorkflowReady: true`**, `launchReady: true`, `launchBlockers: []`.
- `legalConfiguration.ready: true`, `privateOnboardingAllowed: true`.
- `blockersCount: 0`, `warningsCount: 1`.

The one warning is a non-blocking configuration notice from `get-deployment-readiness.ts`; its text is not exposed publicly. Full JSON: [`healthz-2026-11-21.json`](evidence/2026-11-21/healthz-2026-11-21.json).

## Acceptance matrix

### Mission A — Athlete Houze hub (https://athletehouze.com)

| Product | User action | Expected | Observed | Result | Evidence | Root cause | Required fix |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Athlete Houze | Open homepage (desktop 1280×800) | Renders, no app error | 200, hero "One athlete. One intelligence hub." 0 console errors and 0 page errors on the recorded journey. | PASS | `a01-home-desktop.jpg`, video `athletehouze-hub-desktop-journey.webm` | — | — |
| Athlete Houze | Click nav "Free Opportunity Scan" | Lands on the scan | Client navigation to `/opportunity-scan`. Title "Free Athlete Opportunity Scan". | PASS | video, `browser-network-summary.json` (`athleteHouze.steps`) | — | — |
| Athlete Houze | Click "Start the free scan" | Intake opens without writing anything | "Step 1 of 5 — Who are you as an athlete?" opens. The only non-GET traffic was Cloudflare RUM beacons. The intake asks for public recruiting info only and warns against entering phone, address, or parent details. | PASS | `a03-opportunity-scan-intake-open.jpg` | — | — |
| Athlete Houze | Complete and submit the scan | Session-local and write-free, or moved to QA | Not executed. Submitting posts to `/api/recruiting-board/build`, which calls `createSession` and creates a durable recruiting session in the production database. That is not session-local, so the test was not run in production. | BLOCKED (moved to isolated QA) | `src/components/recruiting-board/RecruitingIntakeForm.tsx`, `src/app/api/recruiting-board/build/route.ts` | Durable write by design | Run the full scan against the preview Worker with the disposable database (`deploy:sites:preview` / `smoke:preview`). |
| Athlete Houze | Click "Explore recruiting" → public Recruiting Board | Real, appropriately sourced data | "Showing 24 of 180 public source opportunities". Each card has a verification badge (Verified current, Fallback only, Recheck needed), a "why it may fit" note, a contact path, and "Open official public source". All 24 visible source links return 200. The page states that Athlete Houze never emails or texts coaches. | PASS | `a04-recruiting-board.jpg`, `recruiting-board-source-link-check.txt` | — | Note: "Verified current" cards show a recheck date of 2026-08-09 (104 days old). Consider a recheck cadence. |
| Athlete Houze | Click nav "Proof Sprint" | $149 one-time offer stated accurately | "The price is $149 one-time · in person, paid at your consultation — this website never takes a card or sends a payment link." "Additional consulting is $65/hour", which matches `src/lib/launch/offer.ts` and the runbook. No subscription wording. The CTAs are `mailto:` reservation links. The page lists what the sprint does not promise or guarantee. | PASS | `a05-proof-sprint.jpg`, network summary (`athleteHouze.steps`, step `A4-proof-sprint`: prices, `oneTime`, `subscriptionWords`) | — | — |
| Athlete Houze | Click "Sign in" | Sign-in opens | `/sign-in?redirect=%2Fopportunity-scan`. The Clerk identifier field renders. | PASS | `a06-sign-in.jpg` | — | — |
| Athlete Houze | Click "Create account" | Sign-up opens | `/sign-up?redirect=%2Fopportunity-scan`. The Clerk email field renders. | PASS | `a07-sign-up.jpg` | — | — |
| Athlete Houze | Signed out, open `/dashboard` (direct and via "Go to your dashboard") | Redirect to sign-in | Redirect chain: `307 /dashboard` → `200 /sign-in?redirect=%2Fdashboard`. The sign-in form renders. | PASS | `a08-dashboard-signed-out.jpg`, `signed-out-route-probe.txt` | — | — |
| Athlete Houze | Signed out, open the parent, coach, athlete, and recruiting areas | No private content | `parent-summary`, `support-team`, `recruiting-board`, `recruiting-board/board`, `passport`, `proof-sprint`, `proof-sprint-cases`, and `athlete-graph` all return 307 to `/sign-in?redirect=…`. `/api/athlete-context` returns 401. `/dashboard/acceptance/ecosystem-handoff` returns 404. An invalid passport share token returns 404. No private markers (emails, case data, operator text) appeared in any rendered page. | PASS | `a09-role-dashboard-parent-summary.jpg`, `browser-network-summary.json` (`signedOutRoleRoutes`) | — | — |
| Athlete Houze | Signed out, open operator routes (`/dashboard/deployment`, `pilot-proof`, `gtm-proof`, `fitmap-research`, `college-coverage`, `demo`) | Not exposed | Each renders the standard "404 — We could not find that page" body with no operator data, but the HTTP status is **200**. `/dashboard/demand-crm` → `/founder/demand-crm` returns a hard 404, which is intended. | PASS (no exposure); low-severity observation | `a09-role-dashboard-deployment.jpg`, `signed-out-route-probe.txt` | `requireOperatorUiPage()` calls `notFound()` after `src/app/dashboard/loading.tsx` has already streamed with status 200, which produces a soft 404. `/dashboard/` is disallowed in `robots.txt`. | Optional: return 404 for these paths before streaming (for example in middleware when the operator UI is disabled). Not changed in this audit because it touches the auth and middleware boundary. |
| Athlete Houze | Mobile and desktop navigation at 1440, 768, 390, and 320 px | No critical overflow or unusable controls | No horizontal overflow on any of 8 key routes at any of the 4 widths. The mobile "Menu" button is 85×44 px. The open drawer shows 6 section links plus Free Scan, Proof Sprint, Create Account, and Sign In, with no tap target under 24 px. Tapping "See the Proof Sprint" navigates at both 390 and 320 px. 0 console errors. | PASS | `a10-mobile-390-home.jpg`, `a11-mobile-390-menu-open.jpg`, `a11-mobile-320-menu-open.jpg`, network summary (`overflow`, `mobileMenu`) | — | — |
| Athlete Houze | Follow every ecosystem and outbound link on the homepage | Each resolves to its intended destination | 5 first-party app links each open the intended host in a new tab (headed recording). 6 third-party links return 200: Hudl, MaxPreps, 247Sports, SportsRecruits, NCSA, and On3/Rivals. On3 returns 403 to `curl` but 200 "Rivals Recruits Home" in a browser. | PASS | `companion-destinations-from-athletehouze.mp4`, `homepage-outbound-link-check.txt` | — | — |
| Athlete Houze | Claim review of 15 public pages | No unverified outcomes, automatic outreach, guarantees, or unavailable services | Every scholarship, guarantee, automatic, or outreach phrase is a disclaimer, for example "Athlete Houze does not promise scholarships, roster spots, NIL income, or contact from coaches." and "Outreach stays draft-only and is never sent automatically." The investor deck heading "The Guarantee Is Momentum, Not Magic" is a slogan, not an outcome claim. App cards label Vanta and NIL Roster "Beta" and NIL Base "Demo". | PASS | network summary (`publicClaimsCrawl`), `a01-home-desktop.jpg` | — | — |
| Athlete Houze | Console, network, redirects across the journey | No client errors | Recorded journey: 0 console errors, 0 page errors, no 4xx/5xx responses except the deliberate 404 probes. The only aborted requests were Next.js prefetches cancelled by navigation. | PASS | `browser-network-summary.json` | — | — |

### Mission B — NIL Roster post-merge (`c44ef77`)

Each row covers both `https://athlete-ledger.vercel.app` (production) and `https://athlete-ledger-beta.vercel.app` (beta) unless it says otherwise.

| Product | User action | Expected | Observed | Result | Evidence | Root cause | Required fix |
| --- | --- | --- | --- | --- | --- | --- | --- |
| NIL Roster | Deployment state | Both READY | Both Vercel commit statuses are `success` ("Deployment has completed"), and both GitHub deployment records report `success`. | PASS (via Vercel-posted GitHub statuses; dashboard not accessed) | `deployment-records.txt` | — | — |
| NIL Roster | Deployment reflects the merge | `c44ef77` | Both live bundles contain `c44ef77`. `/status` shows "Build c44ef77". | PASS | `deployment-records.txt`, `b-athlete-ledger-status.jpg`, `b-athlete-ledger-beta-status.jpg` | — | — |
| NIL Roster | Open `/`, `/status`, `/waitlist` (desktop and 390 px) | Render successfully | All return 200 and render. No horizontal overflow at 1280 or 390 px. 0 console errors. | PASS | `b-*-status.jpg`, `b-*-waitlist.jpg`, `b-mobile-beta-waitlist.jpg`, video `nilroster-beta-public-and-protected-routes.webm` | — | — |
| NIL Roster | Fresh load of `/status` | No Supabase profile/session probe | Requests go only to the page's own host: 0 Supabase requests, 0 non-GET requests, no iframes. No "Supabase configured", "Session present", `returnTo`, or "Unknown error" text. | PASS | network summary (`nilRosterFollowUp.statusFresh`) | — | — |
| NIL Roster | Open `/waitlist` (first visit) | Truthfully says signups are not collected | Heading "Early Access", then "Early-access signups are not being collected here right now. You can create a free account to open NIL Roster instead." No `VITE_` text and no "I already joined" link. | PASS | `b-athlete-ledger-waitlist.jpg`, `b-athlete-ledger-beta-waitlist.jpg` | — | — |
| NIL Roster | Open `/waitlist` as a returning visitor with the legacy `al_waitlist_joined` flag | No waitlist promise | **"✓ You're on the list — We'll notify you when NIL Roster launches."** shows on both hosts. Separately, on every visit, the tab title, `og:title`, and `twitter:title` read "NIL Roster — Join Waitlist", and the description says "Get early access…". After "Create a free account", the signup page keeps the "Join Waitlist" tab title. | **FAIL** | `b-athlete-ledger-beta-waitlist-returning-visitor.jpg`, network summary (`nilRosterWaitlistReturningVisitor`) | `src/pages/Waitlist.tsx` reads the joined flag without checking that a form is configured, sets the waitlist title unconditionally, and never restores the title on unmount. The flag was set by the "I already joined" button that production showed before #25. | Repair: [nil-biz-matcher PR #26](https://github.com/Rexfordd2/nil-biz-matcher/pull/26) (not merged or deployed). |
| NIL Roster | Click "Create a free account" on `/waitlist` | Working signup entry, no broken button | Navigates to `/auth/signup`. The email and password fields render. No request was sent. | PASS | network summary (`nilRosterFollowUp.waitlistCta`) | — | — |
| NIL Roster | Public pages perform no unexpected writes | None | 0 first-party non-GET requests on `/`, `/status`, and `/waitlist`. The homepage's embedded YouTube video sends YouTube telemetry POSTs (third-party and expected for an embed). | PASS | network summary (`nilRoster.*.network`) | — | — |
| NIL Roster | Signed out, open `/app`, `/app/today`, `/app/passport/profile`, `/app/recruiting/board`, `/app/settings`, `/onboarding` | Stay protected | Each shows the sign-in gate ("Welcome to NIL Roster — Create an account or sign in…") or "Sign in to finish setting up". No private data. The gate makes one anonymous-role `GET /rest/v1/user_data?anon_id=eq.<random client id>` that returns `[]`, which matches the repo's "Deny anonymous user_data selects" policy. | PASS | `b-athlete-ledger-beta-app-today.jpg`, network summary (`appAnonReads`) | — | Observation: the gate subtitle uses `text-gray-300` on a light card, which is nearly invisible, and the gate still offers "Join Waitlist". Both are in `AuthGate.tsx`, on the authenticated boundary deferred under Issue #24. |
| NIL Roster | Signed out, open `/debug/build` and `/debug/discover-recruiting` | Not reachable | Both redirect to `/`. | PASS | network summary | — | — |
| NIL Roster | Anonymous access to Vercel preview deployments | Previews protected | Beta project (`athlete-ledger-beta`): production and preview deployment URLs return 302 to `vercel.com/sso-api`. Production project (`athlete-ledger`): preview deployments `hxq7tss7d` (`eb4d24e`) and `2cirt0045` (`63cc4c8`) return **200 to anonymous visitors**. Those preview bundles contain no Supabase URL, so they are backend-less UI shells. | **FAIL** (production project only) | `deployment-records.txt` | Vercel Deployment Protection is not enabled for preview deployments on the `athlete-ledger` project. | The project owner should enable Vercel Authentication (Standard Protection) on `athlete-ledger`. Not changed by this audit. |

### Mission C — Companion destinations (links followed from the Athlete Houze homepage)

| Product | User action | Expected | Observed | Result | Evidence | Root cause | Required fix |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Secrets of Athleticism | Click "Open Secrets of Athleticism" | Opens the live public lab, account optional | `https://secrets.athletehouze.com/` returns 200 "Secrets of Athleticism Research Lab": "What should I pay attention to today?" The lab sections (Today, My Body, Video Assessment, Ask Secrets) render signed out, with Sign in and Create account in the header. The page states "Body entries are saved only after account and age/guardian acknowledgment." The guided "Get my next step" flow was not run. Clerk loads from `clerk.athletehouze.com`. No public health endpoint (`/api/health` returns 404). | PASS (public entry); authenticated product not verified | `c-secrets-entry.jpg`, recording | — | — |
| Vanta | Click "Open Vanta" | Beta site that invites athletes to join | `https://vanta-beta.vercel.app/` returns 200 "Train with direction. Compete with proof." with "Join the beta" and "Sign in". `/signup` says "Invitation required — controlled invite-only beta". `/api/health` returns `{"status":"ok","appVersion":"f5e2b40…"}`. | PASS (public entry and health); clip analysis not verified (invite-only) | `c-vanta-entry.jpg`, `deployment-records.txt` | — | — |
| GameSpeed | Click "Open GameSpeed", start "Begin benchmark" | Public app; first test runs without signing up | `https://gamespeed.vercel.app/` returns 200 "Train your instincts", including the text "No signup required for your first test". "Begin benchmark" starts the 60-second Panther Readiness test with a live countdown and score. No sign-up wall. The test makes no backend requests (own host and fonts only). | PASS; cross-session score tracking not verified | `c-gamespeed-benchmark-started.jpg`, network summary (`gamespeedBenchmark`) | — | — |
| NIL Roster | Click "Open NIL Roster" | Beta; free account required to open the app | `https://athlete-ledger-beta.vercel.app/` returns 200 with "Create Account" and "Log In". `/app/*` shows the sign-in gate. Supabase is reachable (the anonymous read returns 200 `[]`). | PASS (public entry and gate); signed-in workflows deferred under #24 | `c-nilroster-entry.jpg`, Mission B rows | — | — |
| NIL Base | Click "Open NIL Base" | Demo environment, no data exchange | `https://nilbase.io/demo` returns 200 "Simulated demo — no real deals or official approvals" and "Try a fictional NIL review"; edits stay in the browser tab. No sign-in for the demo. `nilbase.io/` redirects to `/demo`. **`/api/health` returns 503 `{"status":"degraded","db":"unreachable"}`.** | PASS (public demo); **FAIL (backend)** | `c-nilbase-entry.jpg`, `deployment-records.txt` | NIL Base cannot reach its database. Out of scope for this repo. | The NIL Base owner should restore database connectivity. Low priority, not changed: Athlete Houze's internal `availabilityEvidence` string for NIL Base (`src/lib/athlete-houze/ecosystem-home.ts`, not rendered publicly) still quotes the older label "Illustrative data only". |

Summary of how Athlete Houze describes each destination:

| Destination | Athlete Houze badge and claim | Accurate? |
| --- | --- | --- |
| Secrets of Athleticism | Live; "account is optional and only needed to save entries" | Yes, for the public entry |
| Vanta | Beta; "Public site invites athletes to join the beta" | Yes. The beta is invite-only, which the Beta badge and "join the beta" wording cover. |
| GameSpeed | Live; "the first test runs without signing up" | Yes, verified by running the benchmark |
| NIL Roster | Beta; "a free account is required to open the app" | Yes, verified at the `/app` gate |
| NIL Base | Demo; "No athlete data is exchanged with Athlete Houze yet" | Yes for the demo. The backend is degraded. |

The data-link badges ("Evidence link supported", "Pairing ready", "Planned") describe authenticated integrations and were not exercised.

## Repairs

| Defect | Repo | Branch / PR | Status |
| --- | --- | --- | --- |
| The unconfigured NIL Roster waitlist tells returning visitors "You're on the list / We'll notify you", and its title and Open Graph tags still say "Join Waitlist" | `Rexfordd2/nil-biz-matcher` | `cursor/nilroster-waitlist-honest-meta-2d59`, [PR #26](https://github.com/Rexfordd2/nil-biz-matcher/pull/26) at `3b9b2a3` | Open, not merged or deployed. 3 regression tests (2 fail on `main`). Full suite 332/332, `tsc -b` and the build pass. Verified in a browser against `vite preview`. |

No Athlete Houze code change was needed: no broken public route, outdated destination, misleading public label, or reproducible client error was found on athletehouze.com.

Owner actions that are outside what this audit may change:

1. Enable Vercel Deployment Protection for preview deployments on the `athlete-ledger` project.
2. Restore NIL Base database connectivity (`nilbase.io/api/health` returns 503).
3. Run the full Opportunity Scan submission against the preview Worker and disposable database.
4. Supply Cloudflare read access, or record the Worker version from the dashboard, so the version-ID baseline can be confirmed.

## Evidence index

- Videos (attached to the audit run, not committed):
  - `athletehouze-hub-desktop-journey.webm`: home, Opportunity Scan intake, Recruiting Board, Proof Sprint, sign-in, sign-up, and dashboard redirect.
  - `nilroster-beta-public-and-protected-routes.webm`: home, `/status`, `/waitlist`, signup CTA, `/app/today` gate, and the `/debug/build` redirect.
  - `companion-destinations-from-athletehouze.mp4`: headed screen recording of all 5 app links opening in new tabs.
  - `nilroster-fix/nilroster-waitlist-fix-local-preview.webm`: PR #26 verified locally.
- Screenshots: [`evidence/2026-11-21/*.jpg`](evidence/2026-11-21/).
- Network, console, redirect, and claim data: [`browser-network-summary.json`](evidence/2026-11-21/browser-network-summary.json).
- Signed-out route probe with first-hop status and final URL: [`signed-out-route-probe.txt`](evidence/2026-11-21/signed-out-route-probe.txt).
- Recruiting Board source links: [`recruiting-board-source-link-check.txt`](evidence/2026-11-21/recruiting-board-source-link-check.txt).
- Homepage outbound links: [`homepage-outbound-link-check.txt`](evidence/2026-11-21/homepage-outbound-link-check.txt).
- Deployments, health endpoints, and preview protection probe: [`deployment-records.txt`](evidence/2026-11-21/deployment-records.txt).
- Health payload: [`healthz-2026-11-21.json`](evidence/2026-11-21/healthz-2026-11-21.json).

## PUBLIC HUB GO / NO-GO

**Public navigation (athletehouze.com, signed out): GO.**
Every public route tested renders without an application error on desktop and mobile. Navigation reaches Opportunity Scan, the Recruiting Board, Proof Sprint, sign-in, and sign-up. Signed-out dashboard and role routes end at sign-in or a 404, with no private or operator content. The $149 one-time, in-person Proof Sprint is stated accurately. Public claims stay non-promissory. All 11 outbound links reach their intended destinations. The one observation is a soft 404 (HTTP 200) on operator routes, which exposes nothing and is excluded from indexing.

**Authenticated product readiness: NOT ESTABLISHED by this audit (no GO claimed).**
Athlete Houze's own health payload reports `dbReachable: true` and `authenticatedWorkflowReady: true`. However, no signed-in journey and no Opportunity Scan submission was executed in production. Companion readiness, by destination:

- Vanta: health OK, but the product is invite-only and untested.
- GameSpeed: the client-side test works; accounts and score tracking are untested.
- NIL Roster: the gate holds; signed-in workflows are deferred under #24.
- Secrets of Athleticism: the public lab renders; saved entries are untested.
- NIL Base: the public demo works, but **its backend is degraded (database unreachable)**.

**NIL Roster public pages: GO with one fix pending.**
Both deployments are ready on `c44ef77`, `/status` is probe-free, and first-time visitors get a truthful waitlist notice. Two items remain:

- [PR #26](https://github.com/Rexfordd2/nil-biz-matcher/pull/26) removes the returning-visitor waitlist promise and the "Join Waitlist" title. It is awaiting review.
- Preview deployments on the `athlete-ledger` project are publicly reachable until the owner enables Deployment Protection.

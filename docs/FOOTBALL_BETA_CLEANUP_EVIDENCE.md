# Football beta cleanup — acceptance evidence

Branch `cursor/football-beta-direct-tools-fb04`, audited against baseline
`ba4ab5d577c1a2dd5c50187ad0b8acc930dbe46e`.

The cleanup keeps nine customer tools as direct destinations, adds a Highlight
Library over public football film, and repairs the defects the audit found in
the retained paths. Nothing was deleted from the database, no route was removed,
Stripe checkout stays disabled, `ENABLE_DEMO_MUTATIONS` and `ENABLE_OPERATOR_UI`
stay off, and nothing was deployed.

## 1. Navigation, before and after

The baseline shipped a grouped hamburger with nine visible entries across five
groups, and a second list of seven working surfaces that were live but hidden
from navigation. Two of the tools the product decision retains — the Recruiting
Board and the Parent/Coach Board — were in that hidden list, and the Passport
was marked `demo`.

| Baseline visible nav | Now |
| --- | --- |
| Home | Home |
| My Athlete → Profile | Kept live, no longer promoted (reachable from Athlete Graph) |
| My Athlete → Athlete Graph | Athlete Graph |
| My Athlete → Parent summary | Kept live, no longer promoted (reachable from Parent/Coach Board) |
| Development → Autopilot | AI Autopilot |
| Development → Intelligence | Intelligence |
| Recruiting → Recruiting FitMap | Recruiting FitMap |
| Recruiting → Proof Sprint | Kept live, no longer promoted |
| Settings | Settings, under an Account group |

Four surfaces that were live but hidden are now direct destinations: Recruiting
Board, Athlete Passport, Parent/Coach Board, and — new — the Highlight Library.
Everything else that used to be listed under `ATHLETE_NAV_PRESERVED` still
resolves; it moved to `ATHLETE_NAV_COMPAT`, which keeps the href helpers and
redirects working without promoting the destination.

Structurally the difference is that there is now exactly one registry.
`ATHLETE_TOOL_NAV` in `src/lib/athlete-houze/athlete-nav.ts` feeds the desktop
sidebar, the mobile drawer, and the minimal Best 25 header, so the three cannot
drift apart. The old `AthleteProductNav` component and its separate
`MODULE_LINKS` list in `AthleteOverviewHome` are gone.

## 2. Route disposition

All 64 page routes in `src/app`, classified. No route in any category was
deleted.

**Retained primary tools (9).** `/dashboard`, `/dashboard/recruiting-board`,
`/dashboard/recruiting-fitmap`, `/dashboard/athlete-graph`,
`/dashboard/intelligence`, `/dashboard/passport`, `/dashboard/autopilot`,
`/dashboard/support-team`, `/dashboard/highlights`.

**Nested retained workflows (15).** `/dashboard/recruiting-board/board`,
`/drafts`, `/plan`, `/review/[sessionId]`; `/dashboard/recruiting-fitmap/colleges`,
`/colleges/[publicKey]`, `/compare`, `/overview`, `/programs/[programId]`,
`/shortlist`; `/dashboard/parent-summary`, `/dashboard/profile`,
`/dashboard/progress`, `/dashboard/journey`, `/dashboard/proof-sprint`.

**Public narrative (12).** `/`, `/football`, `/experience`, `/investors`,
`/investor-deck`, `/investor-package`, `/founding-athlete`, `/opportunity-scan`,
`/portfolio-preview`, `/recruiting-board`, `/proof-sprint`, `/ecosystem-demo`.

**Account and legal utility (12).** `/sign-in`, `/sign-up`, `/dashboard/setup`,
`/dashboard/settings`, `/dashboard/auth-check`, `/dashboard/access-denied`,
`/account/readiness`, `/privacy`, `/privacy/request`, `/terms`,
`/invite/[token]`, `/passport/share/[token]`.

**Operator-only (11).** `/dashboard/college-coverage`, `/dashboard/demand-crm`,
`/dashboard/demo`, `/dashboard/deployment`, `/dashboard/fitmap-research`,
`/dashboard/gtm-proof`, `/dashboard/pilot-proof`,
`/dashboard/proof-sprint-cases`, `/dashboard/proof-sprint-cases/unlock`,
`/founder/demand-crm`, `/dev/health`. Unlinked from customer navigation and
still gated by `ENABLE_OPERATOR_UI`.

**Deprecated customer surfaces, kept as working URLs (5).**
`/dashboard/fitmap` and `/dashboard/recruiter-map` redirect with their safe
query context preserved; `/demo`, `/demo/walkthrough` and `/demo/contact-tools`
remain reachable and unlinked.

## 3. The PR #9 review findings, R1 through R8

The review at `ada23e8598b86109cac6bd37d016a8139e01ec96` raised eight findings.
Each was re-checked against the source before anything changed; none turned out
to be already fixed, and none turned out to be misdiagnosed. Dispositions:

| ID | Disposition | Principal changed files | What proves it |
| --- | --- | --- | --- |
| R1 | Fixed | `e2e/a11y/retained-tools.spec.ts`, `e2e/retained-tools/*.spec.ts`, `e2e/helpers/authenticated-acceptance.ts`, `e2e/helpers/axe-blocking.ts`, `e2e/a11y/highlight-library-workflow.spec.ts` | `src/lib/qa/acceptance-suite.test.ts` (no `test.skip(true)` in any spec; each of the six workflows has a body that asserts); the highlight workflow runs unauthenticated, 12 passing |
| R2 | Fixed | `src/lib/support-team/derive-signals.ts`, `project-board.ts`, `load-board.ts`, `family-summary.ts`, `src/components/support-team/ParentCoachBoard.tsx` | `src/lib/support-team/parent-coach-board.test.ts`, `src/lib/intelligence-spine/role-projection.test.ts`; `e2e/retained-tools/coach-invitation.spec.ts` asserts the absent labels in the coach's own rendered board |
| R3 | Fixed | `src/lib/support-team/invitations.ts`, `src/app/actions/support-team-actions.ts`, `src/app/actions/select-active-athlete.ts`, `src/components/support-team/InviteAcceptClient.tsx` | `src/lib/support-team/support-team.test.ts` (resumable acceptance); `e2e/retained-tools/parent-invitation.spec.ts` starts with another athlete active and asserts the switch |
| R4 | Fixed | `src/lib/athlete-houze/athlete-nav.ts`, `workspace-context.ts`, `workspace-context-types.ts`, `src/components/athlete-houze/AthleteToolNav.tsx` | `src/lib/athlete-houze/athlete-nav.test.ts`; `e2e/retained-tools/populated-tools.spec.ts` requests every offered destination and requires a sub-400 status |
| R5 | Fixed | `src/lib/next-step/*` (new), `src/app/dashboard/page.tsx`, `src/app/dashboard/autopilot/page.tsx`, `src/components/next-step/NextStepCard.tsx`, `src/components/dashboard/AutopilotWorkspace.tsx` | `src/lib/next-step/decide-next-step.test.ts`, `surface-consistency.test.ts`; `e2e/retained-tools/autopilot-next-step.spec.ts` compares the two surfaces' `data-next-step-id` |
| R6 | Fixed | `src/app/actions/update-canonical-identity.ts` (new), `src/components/dashboard/GraphIdentityForm.tsx` (new), `src/lib/passport/generate-athlete-passport.ts`, `resolve-current-school.ts` (new), `src/lib/athlete-graph/self-reported-fields.ts` (new) | `src/lib/auth/canonical-identity-edit.test.ts`, `src/lib/passport/passport.test.ts`; `e2e/retained-tools/graph-passport.spec.ts` saves, reopens in a second browser context, and reads the Passport facts |
| R7 | Fixed | `src/components/highlights/HighlightLibrary.tsx`, `HighlightPlayer.tsx`, `HighlightPlayerFocus.tsx` (new), `HighlightFilters.tsx` | `src/lib/highlights/highlights.test.ts`; `e2e/a11y/highlight-library-workflow.spec.ts` reproduces X→X, X→Hudl and Hudl→X and checks focus at 390px — the browser reproduction the finding asked for |
| R8 | Fixed for the UI, **blocked for two of the three hashtags** | `src/lib/highlights/curated-highlights.v1.ts`, `curation.ts` (new), `scripts/verify-highlight-sources.ts`, `docs/HIGHLIGHT_LIBRARY_MAINTENANCE.md`, `src/components/highlights/HighlightFilters.tsx` | `src/lib/highlights/curation.test.ts`, `npm run highlights:verify`; coverage counted in section 7 |

## 3b. Follow-up review of `03693fb`

The review of `03693fbc7df9e4cb9b938276148c634092297d65` confirmed the PR
is still open, GitHub verify succeeds, and production still reports
`ba4ab5d577c1a2dd5c50187ad0b8acc930dbe46e`. It also found that “nothing in
the code is waiting on a change” was not supported. Those findings were
repaired in source at `cb359a41fd652630c4f5794f126a3b14f1da4973`, then
`8eebef6` (unused test imports) and `753bed2` (fixture-name pin). This
document is the following evidence-only commit.

| Finding | Source repair | Executed here | Still blocked |
| --- | --- | --- | --- |
| Invitation recovery reachable | Same-user preview is `resumable` with Continue. Selection must succeed before success. Injected post-claim / activation / relationship failures in `invitation-recovery.test.ts`. Parent spec no longer treats “already used” as recovery. | Unit behavior tests passed. Authenticated reload-and-resume in a browser: **blocked** | Clerk + preview DB |
| Athlete context on forms / Home / Best 25 | `expectedAthleteId` on check-ins without request, measurements, and member ops. Session lookup by athlete id. Queue load failure is `loadError`, not empty. Best 25 hydrates `/api/workspace-nav` and starts with an empty pending menu. | Unit tests passed. Two-tab stale-form write and parent-with-two-boards: **blocked** | Clerk + preview DB |
| Support-board projection | Effective grants ∩ role ceiling ∩ link. Cadence from readable check-ins. “No film available in your view” when film is withheld. | `board-role-boundaries.test.ts` passed, including private-marker fixtures | Rendered board/print against a live preview: **blocked** |
| Authenticated fixtures | Distinct Preview Athlete Reed / Parent Cole / Coach Hayes. Badge identity. Mandatory operations. One Clerk env path: `e2e/.env.clerk.testing.local`. | Suite pins and required-mode failure by name | Live identities |

R1–R8 from the earlier review stay in place. This pass did not redesign them.

A later tightening at `b7e6eaa` makes Graph/Passport assert the fixture
height/unit/source on one measurement row, a mandatory QB position, and
exactly `Not recorded` for current school. Autopilot finishes one task by
stable id and re-reads that id after reload. `GlassPanel` now forwards
`data-*` attributes so those ids actually reach the DOM. Completed Autopilot
work stays listed under “Recently finished.”

`npm test` at `b7e6eaa`: 2064 passed, 2 skipped. `npm run typecheck` clean.
`AH_AUTHENTICATED_ACCEPTANCE=required npm run test:e2e:retained:required`
failed naming `CLERK_SECRET_KEY` and
`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` / `CLERK_PUBLISHABLE_KEY`. All six
authenticated scenarios remain **blocked**.

Preview
`https://athlete-houze-football-beta-preview.athlete-houze.workers.dev`
now answers public GET with HTTP 200 (`appMode: preview`, `dbConfigured`
and `dbReachable` true, `demoReadonly` true). That Worker is **not**
confirmed as the tested application revision:

- `/api/healthz` omits `releaseSha` (this branch always emits the field).
- `/dashboard/highlights`, `/experience`, and `/recruiting-board` return
  404 on that host; they exist on this branch.
- Production `/api/healthz` still reports
  `ba4ab5d577c1a2dd5c50187ad0b8acc930dbe46e`.

No mutation tests were run against the stale preview Worker or against
production.

Populated athlete/parent/coach UX review (desktop and phone) is **blocked**
on Clerk identities and on a preview that actually serves this SHA.
Anonymous screenshots from `753bed2` remain the accessible public-surface
set. `npm run highlights:verify` was re-run at `81dd363`: 20/20 sources,
`#highschoolfootball` 3, `#collegerecruit` 0, `#d1bound` 0, rankings 0.

## 3c. Preview build preparation at `59413b3`

Reviewed head `83bd538`. Latest application change remains `b7e6eaa`.
Source on this branch now prepares an authenticated preview package
without inventing runtime credentials.

| Change | Why |
| --- | --- |
| Preview build forces `NEXT_PUBLIC_DEMO_MODE=false` | Signed-in athlete resolution, not the demo-hint path |
| Shared `withBakedReleaseMarker` | Preview artifact reports the clean pushed SHA; tracked marker restored on failure. Production still uses the same helper. |
| Preview build/deploy use `artifact-guard` | Local `.env.preview.local` / `e2e/.env.clerk.testing.local` / fixtures cannot ship in the Worker |
| `gitHeadMatchesRemoteTip` uses `@{u}` | Preflight no longer looks at retired `feat/mvp-static-shell` |
| Smoke requires identity | `appMode` preview, reachable DB, exact `releaseSha`, plus `/experience`, `/recruiting-board`, `/dashboard/highlights` |

`npm test` at `59413b3`: 2072 passed, 2 skipped. Typecheck clean. Lint
clean on the edited files.

`npm run preview:env:verify` failed: `.env.preview.local` is absent.
Wrangler is not authenticated in this environment. GitHub Actions / Preview
environment secrets are not readable (403). No values were invented to pass
presence checks. `DEMO_ATHLETE_ID` and the recruiting-engine URL/token are
still consumed (demo-athlete write refusal; external board builds). They
were not replaced with placeholders.

Required retained e2e, populated UX, and a preview that serves `59413b3`
remain **blocked**. Highlight counts are unchanged and still separate.

## 4. Checks run

Application production build, sites package, accessibility, layout
measurement, source verification, and the retained e2e gate ran at
`753bed2c5a106c6ec48244511dcd178f0ee0797f`. Earlier numbers at `86ad9a7`
are not reused as proof of this head.

Environment: Node 22, local production build (`npm run build` then
`npx next start --port 3100`), no Clerk keys and no `DATABASE_URL`.
Ignored credential files (`e2e/.env.clerk.testing.local`,
`.env.clerk.testing.local`, `.env.preview.local`, `.env.local`) are
absent. Matching Clerk / `DATABASE_URL` / `E2E_USER_*` names in the
process environment are unset. `gh` is available read-only; secret listing
is not. Preview target remains
`https://athlete-houze-football-beta-preview.athlete-houze.workers.dev`.
A later GET from this environment received HTTP 200, but the served
revision is not this branch (see section 3b). No preview deploy was
performed from this pass.

**Passing (this head).**

| Check | Result |
| --- | --- |
| `npm run typecheck` | clean |
| `npm test` | 2064 passed, 2 skipped, 177 files (1 file skipped) |
| `npm run build` | succeeds |
| `npm run build:sites` | succeeds; production package clean, 1854 files scanned, 0 advisory; artifact SHA `753bed2` |
| `npm run check:links` | no dead internal links across 66 routes and 426 files |
| `npm run test:a11y` | 154 passed, 8 skipped |
| `npm run highlights:verify` | all 20 sources verified on 2026-09-07; `#highschoolfootball` 3, `#collegerecruit` 0, `#d1bound` 0, ranking provenance 0 |
| `npm run measure:layout` | no measured overflow, clipped control, or undersized target at 1440/768/390/320 or 200% zoom on the public and Highlight Library routes |

**Passing with pre-existing warnings.**

| Check | Result |
| --- | --- |
| `npm run lint` | 0 errors, 9 unused-variable warnings in files this pass did not introduce |

**Skipped, with the reason recorded in the run output.**

| Check | Skipped | Reason |
| --- | --- | --- |
| `npm run test:a11y` | 8 | Four assertions × two viewports (desktop, mobile). Each needs `CLERK_SECRET_KEY`; without it `src/middleware.ts` stays on the www→apex path and cannot call `auth.protect()`, so there is nothing to assert: anonymous tool-content leak, protected-route redirect, `/dashboard/setup` intake, and protected public links |
| `npm test` | 2 | `preview-claim-neon.integration.test.ts` needs a preview database; unchanged by this branch |
| `npm run test:e2e:retained` | 8 | Clerk keys absent. Setup skips with the named variables; the seven scenario bodies never start. **Not a passed authenticated gate. A skip is not acceptance.** |

**Blocked — required authenticated scenarios.**

| Scenario | Result |
| --- | --- |
| parent invitation + resume from the invite page | **blocked** |
| coach invitation and ceiling | **blocked** |
| Graph save → Passport facts (70 in, position/school values) | **blocked** |
| Home → Board → FitMap add/select/compare | **blocked** |
| Autopilot submit / reviewer / complete | **blocked** |
| populated tools + owned Best 25 + parent/coach views | **blocked** |

Ordinary `npm run test:e2e:retained`: 8 skipped, 0 passed. Required mode
(`AH_AUTHENTICATED_ACCEPTANCE=required`) failed immediately with:

`Authenticated acceptance was required but cannot run. Missing: Clerk server
key (CLERK_SECRET_KEY); Clerk publishable key
(NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY or CLERK_PUBLISHABLE_KEY). Provide them
in e2e/.env.clerk.testing.local or the run environment.`

The highlight workflow is the sixth scenario and does not need those
credentials; it is in `e2e/a11y/highlight-library-workflow.spec.ts` and ran
as part of `npm run test:a11y` (12 passed after a stale `next start` leftover
was replaced).

## 5. Results by kind

**UI and layout.** `npm run measure:layout` walks the rendered boxes of the
public and unauthenticated-reachable surfaces at 1440, 768, 390 and 320 rather
than reading `documentElement.scrollWidth`, which the global
`body { overflow-x: hidden }` guarantees a clean answer from either way. It
reports elements extending past the viewport, controls a scoped
`overflow: hidden` ancestor has clipped, and interactive controls under 44px.
The same helper (`e2e/helpers/measure-layout.ts`) runs inside the accessibility
specs, including at 200% zoom on the populated Highlight Library, and inside the
authenticated populated pass. Reduced motion is handled once in
`src/app/globals.css` and read by the two components that animate from
JavaScript.

**Authorization.** Role boundaries are asserted in three places that do not
share an implementation: unit tests over the projection functions
(`parent-coach-board.test.ts`, `role-projection.test.ts`,
`passport-authorization.test.ts`), the navigation projection test
(`athlete-nav.test.ts`), and the authenticated scenarios, which assert the
*rendered* board for an invited parent and an invited coach and then request the
withheld URLs directly to confirm they still fail closed. The parent scenario
also asserts the two boundaries that can be grounded in the ceilings —
`support_team_manage` and `passport_config` — rather than claiming an outreach
restriction the product does not enforce by role. Outreach is draft-only for
every role because there is no send path at all.

**Persistence.** `e2e/retained-tools/graph-passport.spec.ts` saves a
self-reported measurement and a canonical identity edit, then opens the same
account in a second browser context and reads both back, which is the check that
distinguishes a real write from a client-side illusion. The board round trip in
`home-board-fitmap.spec.ts` resumes the same session id through FitMap shortlist
and compare and confirms the board still reads as owned.

**Provider playback — three different facts.**

1. **URL and metadata verification.** `npm run highlights:verify` rechecked
   every published entry against Hudl page/embed `200` and X oEmbed plus
   syndication video facts. 20/20 sources still matched on 2026-09-07.
2. **Widget readiness.** After Load, the capture for Parrish Myers III shows
   the X embed widget. That is one clip’s widget, not a playing video, and
   not 20 clips.
3. **Actual playback.** Not established. A blocked-provider fallback test
   and screenshot prove the honest refusal path (“The X player did not
   load…”, source link still offered). That does not prove that all 20 clips
   play.

Nothing third-party is requested until the viewer asks. The player resets by
clip identity (React key). The workflow spec blocks the provider hosts, asks
for a player, and asserts that the source link stays reachable and that the
status line never claims playback.

**Hashtag and ranking content.** Counted in section 7. This is the one
requirement that is partly blocked.

## 6. Screenshots

Reproduce with:

```
npm run build
npx next start --port 3100
npx tsx scripts/capture-cleanup-screenshots.ts
```

Output goes to `artifacts/screenshots/cleanup/` inside the checkout
(gitignored), with a `MANIFEST.md` listing every file and, when the
authenticated pass did not run, naming exactly which credentials were missing.
Override the directory with `SHOT_OUT_DIR`. This run wrote
`artifacts/screenshots/cleanup-753bed2/`.

A reviewer-accessible ZIP and contact sheet were attached to this agent run:

- `/opt/cursor/artifacts/football-beta-cleanup-screenshots-753bed2.zip`
- `/opt/cursor/artifacts/cleanup_screenshot_contact_sheet.png`

Eight representative images are also committed at
`docs/evidence/cleanup-screenshots/` so GitHub raw URLs work outside
Cursor. Workspace-only agent artifact query links return HTML, not PNG.

**Anonymous pass, 39 images at 1440, 768, 390 and 320.** Inspected in
`docs/FOOTBALL_BETA_CLEANUP_SCREENSHOTS.md`. Marketing, football lead magnet,
investors, pre-claim Recruiting Board, mobile drawer, and Highlight Library
in idle, filtered, empty, widget-after-Load, and provider-refused states.

**Authenticated pass — blocked here.** Home and the other seven
record-resolving tools, the owned Best 25 document, the drawer over populated
Home, and parent/coach board variants were not photographed. Fixture names,
once those identities exist, are Preview Athlete Reed, Preview Parent Cole,
and Preview Coach Hayes. None of that is live recruiting evidence.

## 7. Hashtag and ranking coverage, counted

The catalog holds 20 published entries: 13 Hudl and 7 X.

| Requested hashtag | Usable videos carrying it |
| --- | --- |
| `#highschoolfootball` | 3 |
| `#collegerecruit` | 0 |
| `#d1bound` | 0 |

Four entries carry any observed hashtag at all; the other 16 carry none, and
each entry records the exact tags read from its own source post. No requested
tag is attached to a clip that does not carry it.

**Verified ranking provenance: 0 of 20.** No entry has a named ranking
publisher with a date and class, so no entry is labeled "Top recruit". All 20
are labeled "Featured film", which is what an editorial selection without
ranking evidence is.

**Blocked, with the precise missing access.** X hashtag search
(`(#highschoolfootball OR #collegerecruit OR #d1bound) filter:videos`) is behind
a login, and this project has no X API credential. Web search results are
candidate discovery, not proof that a post exists, carries video, or carries a
tag — so they were not treated as sources. What was done instead: the
curation/import path is implemented and tested
(`src/lib/highlights/curation.ts`, `curation.test.ts`), it verifies a manually
supplied canonical URL against X's public oEmbed and syndication endpoints and
against Hudl's embed URLs, and `npm run highlights:verify` re-checks every entry
in the catalog. Three posts carrying `#HighSchoolFootball` were found and
verified this way and are in the catalog. No paid API was provisioned, no
scraping workaround was added, and no clip was invented. Closing `#collegerecruit`
and `#d1bound` needs either an X API credential with search access or a list of
canonical post URLs; the import path is ready for either.

Operational detail — recheck cadence, takedown handling, and the exact
verification procedure — is in `docs/HIGHLIGHT_LIBRARY_MAINTENANCE.md`, not in
customer UI. The paragraph about missing project credentials has been removed
from `HighlightFilters.tsx`.

## 8. Defects verification found, and fixed

Earlier passes are recorded in the branch history; these are the ones this pass
found by running the thing rather than reading it.

The mobile drawer returned focus to a trigger that was still `inert`. The
overlay marks every sibling of itself inert while open, which is what removes
background controls from tab order and from the accessibility tree — but the
trigger is one of those siblings, and an inert element cannot take focus. The
teardown now lifts `inert` first and focuses second, which is the only order
that works, and `athlete-nav.test.ts` pins that order.

A transient gateway failure emptied the whole menu. `allowedToolIds` was an
array, so "authorization says this viewer may open nothing" and "we could not
resolve authorization" were the same value. It is now `string[] | null`, and
null falls back to the unprojected registry: the page guards fail closed, the
chrome does not.

Fragment navigation to the player landed short of it on a phone. The router's
own scroll ran against a layout that was still settling and the smooth-scroll
animation finished last, leaving the player control off screen even though the
heading had focus. `HighlightPlayerFocus` now corrects the position after commit
with an instant scroll, and only when the clip actually changed, so a deep link
and the browser's own restoration are left alone.

Attribution read "… on X on X." next to the video, because the catalog's
`attributionLabel` already ends in the provider name and the player appended it
again.

## 9. Blockers

Credentials are **not** the only remaining work. Source repairs for invitation
recovery, athlete-context consistency, board projection, and fixtures are
in `753bed2`. What this environment still cannot prove is the authenticated
behavior those repairs exist to finish.

**Authenticated preview deploy — blocked on operator credentials.**
Missing names, where they belong, and the exact setup step:

| Name | Location | Exact operator step |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `.env.preview.local` | Preview/development Clerk instance (not production). |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | `.env.preview.local` | `/sign-in` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | `.env.preview.local` | `/sign-up` |
| `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL` | `.env.preview.local` | `/dashboard/setup` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` | `.env.preview.local` | `/dashboard/setup` |
| `APP_ENV` | `.env.preview.local` | `preview` |
| `RECRUITING_BOARD_SESSION_STORE` | `.env.preview.local` | `db` |
| `PREVIEW_SITE_URL` / `SITE_URL` / `NEXT_PUBLIC_SITE_URL` | `.env.preview.local` | `https://athlete-houze-football-beta-preview.athlete-houze.workers.dev` (or `https://beta.athletehouze.com`). Never apex/www. |
| `NEXT_PUBLIC_DEMO_MODE` | `.env.preview.local` | `false` (the build also forces this) |
| `PRODUCTION_DATABASE_HOST_FINGERPRINT` | `.env.preview.local` | Production DB hostname only, so preflight can prove isolation |
| `PREVIEW_DATABASE_ASSERTION` | `.env.preview.local` **and** `e2e/.env.clerk.testing.local` | Set `confirmed_non_production` **after** comparing the preview DB host to that fingerprint |
| `DATABASE_URL` | Preview Worker secret **and** local `.env.preview.local` for preflight | Isolated preview Postgres. Confirm host ≠ production, then `npx wrangler secret put DATABASE_URL --config wrangler.preview.jsonc` |
| `CLERK_SECRET_KEY` | Preview Worker secret **and** `e2e/.env.clerk.testing.local` | Matching preview Clerk secret. Never in client bundle or `wrangler.preview.jsonc` vars. `npx wrangler secret put CLERK_SECRET_KEY --config wrangler.preview.jsonc` |
| `DEMO_ATHLETE_ID` | `.env.preview.local` **and** Worker secret | UUID of a real synthetic athlete row on the isolated DB after seed/migration — not a made-up presence string |
| `RECRUITING_ENGINE_SERVICE_URL` | `.env.preview.local` **and** Worker secret | Real isolated/external engine base URL. Loopback and `.invalid` / `example.com` are rejected. |
| `RECRUITING_ENGINE_SERVICE_TOKEN` | `.env.preview.local` **and** Worker secret | Matching isolated engine token |
| `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` | this agent environment / Wrangler login | Authenticate Wrangler for Worker `athlete-houze-football-beta-preview` only. Production Worker `athlete-houze` stays out of scope. |
| `E2E_USER_A_EMAIL` | `e2e/.env.clerk.testing.local` | Distinct preview athlete (Preview Athlete Reed) |
| `E2E_USER_B_EMAIL` | `e2e/.env.clerk.testing.local` | Distinct preview parent (Preview Parent Cole) |
| `E2E_USER_C_EMAIL` | `e2e/.env.clerk.testing.local` | Distinct preview coach (Preview Coach Hayes) |
| `PLAYWRIGHT_BASE_URL` | `e2e/.env.clerk.testing.local` | The verified preview host **after** `/api/healthz` reports this branch SHA |

Also add the preview Clerk instance to the selected host allowlist
(`athlete-houze-football-beta-preview.athlete-houze.workers.dev` and, if
used, `beta.athletehouze.com`).

Exact sequence after those exist:

```
npm run preview:env:verify
npm run build:sites:preview
npm run predeploy:preview
npm run deploy:sites:preview
SITE_URL=https://athlete-houze-football-beta-preview.athlete-houze.workers.dev npm run smoke:preview
npm run test:e2e:retained:required
```

Do not point any of that at production. This pass did not invent values
and did not deploy.

**Hashtag and ranking content — blocked separately**, as counted in
section 7. `#collegerecruit` 0, `#d1bound` 0, verified rankings 0. Public
search did not yield a canonical `x.com/.../status/...` URL that the import
path could verify. Mirror reprint sites are not sources. No X API
credential is present, and none was purchased.

**Not attempted, by instruction.** No production Worker deploy, no
production database change, no apex/www change, no merge, no live Stripe,
no email or DM to real people, no mutation tests against production.
Preview deploy was authorized but could not start without the names
above. Live Stripe checkout stays disabled and both demo and operator
flags stay off.

## 10. Rollback

Every commit on the branch is independently revertable and no migration was
added, so there is no database state to undo.

- Reverting `43f8693` alone restores the previous navigation and leaves the
  functional repairs in place, because `ATHLETE_NAV_COMPAT` keeps the old hrefs
  resolving either way.
- Reverting the work-package commits from `117287b` forward, newest first,
  unwinds this completion pass without touching the earlier cleanup.
- The Highlight Library is additive: removing `/dashboard/highlights` and its
  nav entry leaves the other eight tools untouched.

## 11. Close-out

- **PR:** https://github.com/Rexfordd2/athlete-houze/pull/9
- **Branch:** `cursor/football-beta-direct-tools-fb04`
- **Reviewed head the follow-up named:** `03693fbc7df9e4cb9b938276148c634092297d65`
- **Application SHA the checks in section 4 ran against:** `753bed2c5a106c6ec48244511dcd178f0ee0797f`
- **Acceptance-tightening SHA:** `b7e6eaa72e388602cd30e55ce999f9fd0944527b`
- **Preview-build source SHA:** `59413b32961414fc7f81ea1c1ae3ec7d853f9bbe`
- **This evidence commit** records that deploy/e2e are still blocked on
  credentials.
- **Production still reports** `ba4ab5d577c1a2dd5c50187ad0b8acc930dbe46e`. This PR was not merged and was not deployed.
- **Preview Worker is reachable but is not this revision.** Do not treat
  its 200 as acceptance of `b7e6eaa`.
- **Important changed behavior (this pass).** Invitation Continue for the
  same user; selection before success. Expected-athlete consistency on
  retained writes. Home/Autopilot use the selected athlete’s board session.
  Queue load failure is recoverable. Best 25 hydrates a role-aware menu.
  Board projection uses effective grants. Fixtures have distinct preview
  names and mandatory operations.
- **Checks actually completed.** Section 4. Highlight workflow 12 passed.
  Required authenticated scenarios are blocked, not accepted.
- **Accessible screenshots.** ZIP and contact sheet on this run; inventory
  in `docs/FOOTBALL_BETA_CLEANUP_SCREENSHOTS.md`.
- **Remaining unmet.** Authenticated gate (Clerk + three identities +
  isolated preview `DATABASE_URL` + `PREVIEW_DATABASE_ASSERTION`). A
  preview Worker that actually serves `b7e6eaa` or later. Populated
  athlete/parent/coach screenshots. `#collegerecruit` / `#d1bound` /
  ranking provenance. Actual playback of all 20 clips.

This document does not claim the app is easy to navigate. It records what
was changed, what was run, what was photographed, and what is still blocked.

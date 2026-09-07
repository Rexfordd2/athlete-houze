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

## 4. Checks run

Application production build, sites package, accessibility, layout
measurement, and source verification ran at
`86ad9a748772d213db51625b5facba554fbe53e0`. The only following application
commit is `a81e29b798eb378a842574ceb3cbc0818529284b`, which teaches Clerk's
setup project the same credential gate and drops an unused binding in a
unit test. This document and `docs/FOOTBALL_BETA_CLEANUP_SCREENSHOTS.md` are
the only files in the following commit.

Environment: Node 22, local production build (`npm run build` then
`npx next start --port 3100`), no Clerk keys and no `DATABASE_URL`.

**Passing.**

| Check | Result |
| --- | --- |
| `npm run typecheck` | clean |
| `npm test` | 2049 passed, 2 skipped, 176 files |
| `npm run build` | succeeds |
| `npm run build:sites` | succeeds; production package clean, 1851 files scanned, 0 advisory |
| `npm run check:links` | no dead internal links across 66 routes and 424 files |
| `npm run test:a11y` | 154 passed, 8 skipped |
| `npm run highlights:verify` | all 20 sources verified on 2026-09-07; `#highschoolfootball` 3, `#collegerecruit` 0, `#d1bound` 0, ranking provenance 0 |
| `npm run measure:layout` | no measured overflow, clipped control, or undersized target at 1440/768/390/320 or 200% zoom on the public and Highlight Library routes |

**Passing with pre-existing warnings.**

| Check | Result |
| --- | --- |
| `npm run lint` | 0 errors, 9 warnings. All nine are unused-variable warnings in files this completion pass did not introduce |

**Skipped, with the reason recorded in the run output.**

| Check | Skipped | Reason |
| --- | --- | --- |
| `npm run test:a11y` | 8 | Four assertions × two viewports (desktop, mobile). Each needs `CLERK_SECRET_KEY`; without it `src/middleware.ts` stays on the www→apex path and cannot call `auth.protect()`, so there is nothing to assert: anonymous tool-content leak, protected-route redirect, `/dashboard/setup` intake, and protected public links |
| `npm test` | 2 | `preview-claim-neon.integration.test.ts` needs a preview database; unchanged by this branch |
| `npm run test:e2e:retained` | 8 | Clerk keys absent. Setup skips with the named variables; the seven scenario bodies never start. **Not a passed authenticated gate.** |

**Not run — blocked on credentials this environment does not have.**

`npm run test:e2e:retained` (the five authenticated scenarios and the populated
axe pass) needs Clerk keys, three synthetic Clerk identities, and a preview
`DATABASE_URL`. In this environment the Clerk setup project skips and the seven
scenario bodies never start — 8 skipped, 0 passed. **That is not a passed
authenticated gate and is not reported as one.**

`AH_AUTHENTICATED_ACCEPTANCE=required npm run test:e2e:retained` was also run
here. It failed immediately with:

`Authenticated acceptance was required but cannot run. Missing: Clerk server
key (CLERK_SECRET_KEY); Clerk publishable key
(NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY or CLERK_PUBLISHABLE_KEY).`

The highlight workflow is the sixth scenario and does not need those
credentials; it is in `e2e/a11y/highlight-library-workflow.spec.ts` and ran
as part of `npm run test:a11y`.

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

**Provider playback.** All 20 catalog entries load through the provider's own
player, and nothing third-party is requested until the viewer asks. The player
resets by clip identity (React key), and each load request carries a generation
stamp so a timer or widget promise from an earlier request cannot move a later
one's phase. The workflow spec blocks the provider hosts, asks for a player,
and asserts that the source link stays reachable and that the status line never
claims playback — a provider can refuse a private clip without the iframe ever
firing `onError`, so source access may not depend on this component noticing.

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
Override the directory with `SHOT_OUT_DIR`.

**Anonymous pass, 39 images at 1440, 768, 390 and 320.** Inventory and
inspection notes are in `docs/FOOTBALL_BETA_CLEANUP_SCREENSHOTS.md`. The
opening marketing page, the public football lead magnet, the investor page, the
Recruiting Board pre-claim intake, the mobile tool drawer open at the three
narrow widths, and the Highlight Library in five states: default, filtered,
over-narrow filter, player loaded on request, and player refused by the provider
with the source link still offered.

**Authenticated pass — not run here.** It captures Home and the other seven
record-resolving tools populated at all four widths, the drawer over populated
Home at 390 and 320, and the Parent/Coach Board as an invited parent and as an
invited coach. It runs when Clerk keys, the three test identities, and
`SHOT_AUTH_BASE_URL` are present; the role variants additionally require that
the authenticated suite has already created those relationships. Records it
photographs are synthetic preview data created through the application's own
forms — the fixture athlete is literally named "Acceptance Test Athlete" — and
the manifest says so. None of it is live recruiting evidence or evidence of a
third-party API integration.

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

**No Clerk keys, no test identities, no preview `DATABASE_URL`.** This is the
only thing standing between this branch and a completed authenticated gate. All
six scenarios, the populated axe pass, and the authenticated screenshot pass are
implemented and committed; they need three Clerk test users (athlete, parent,
coach) in `e2e/.env.clerk.testing.local` or the run environment, plus a preview
deployment with its own database. Nothing in the code is waiting on a change.

**Two of the three requested hashtags are uncovered**, as counted in section 7.

**Not attempted, by instruction.** No deployment, no merge, no DNS change, no
payment activation, no email or DM sent. Live Stripe checkout stays disabled and
both demo and operator flags stay off.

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
- **Reviewed head the findings named:** `ada23e8598b86109cac6bd37d016a8139e01ec96`
- **Code the checks in section 4 ran against:** `86ad9a748772d213db51625b5facba554fbe53e0`, plus the clerk-setup gate at `a81e29b798eb378a842574ceb3cbc0818529284b`
- **Important changed behavior.** One nav registry, projected by capability.
  Invitation acceptance selects the invited athlete. Home and Autopilot share
  one next-step model. Canonical identity is editable next to Graph. Passport
  position and school come from canonical facts. Highlights are a video
  library with clip-keyed player reset, mobile player focus, and honest
  fallback. The `test.skip(true)` placeholder is gone.
- **Checks actually completed.** Section 4. The highlight workflow ran in a
  browser, 12 passing. The five authenticated workflows exist and skip by
  name; they have not been driven against a live Clerk identity in this
  environment.
- **Accessible screenshots.** `docs/FOOTBALL_BETA_CLEANUP_SCREENSHOTS.md`.
  Reproduce locally; do not depend on an agent-only viewer.
- **Remaining unmet.** Authenticated populated screens (Clerk + preview
  database). `#collegerecruit` and `#d1bound` coverage (X search access or
  supplied canonical posts). Zero ranking provenance.

This document does not claim the app is easy to navigate. It records what
was changed, what was run, what was photographed, and what is still blocked.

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

## 3. Checks run

Everything below was run on this branch at `e719e24`.

| Check | Result |
| --- | --- |
| `npm run typecheck` | clean |
| `npm run lint` | 0 errors, 9 warnings, all pre-existing and untouched by this branch |
| `npm test` | 1935 passed, 2 skipped, 167 files |
| `npm run build` | succeeds |
| `npm run build:sites` | succeeds; production package clean, 1865 files scanned, 0 advisory |
| `npm run check:links` | no dead internal links across 66 routes and 418 files |
| `npm run test:a11y` | 136 passed, 10 skipped |

New test files: `src/lib/highlights/highlights.test.ts`,
`src/lib/passport/passport-authorization.test.ts`,
`src/lib/support-team/parent-coach-board.test.ts`,
`src/lib/intelligence-spine/role-projection.test.ts`, and
`e2e/a11y/retained-tools.spec.ts`.

## 4. Defects the verification pass found and fixed

Three problems surfaced during verification rather than during implementation,
and all three are fixed on this branch.

The mobile tool drawer was effectively unusable. Its button sits inside a
`backdrop-blur` header, and a blurred element becomes the containing block for
`position: fixed` descendants — so the overlay sized itself to the header, not
the viewport. Measured at 390px wide it was 390×68 with a 320×100 panel, which
meant the nine-destination menu rendered roughly one visible row inside a 100px
scroll box. The overlay is now portalled to `document.body`, and a test measures
the panel height so this cannot silently return.

The ecosystem caption in `ProductChrome` used `text-white/40`, about 2.4:1
against the carbon background, and failed contrast on all eight public pages
that carry the product chrome. This predates the cleanup; it is now `text-muted`
at roughly 7.7:1.

In the Highlight Library, the results list had no accessible name and the source
attribution link was a bare inline anchor below the 44px target the product
decision requires. Both are corrected.

## 5. Screenshots

35 screenshots at 1440, 768, 390, and 320, in
`/opt/cursor/artifacts/screenshots/cleanup-final`, with a `MANIFEST.md`
listing each one. Reproduce with `npm run build`, `npx next start --port 3100`,
then `npx tsx scripts/capture-cleanup-screenshots.ts`.

Covered: the opening marketing page, the public football lead magnet, the
investor page, the Highlight Library in its default, filtered, empty-result and
player-loaded states, the Recruiting Board pre-claim intake, and the mobile tool
drawer open at the three narrow widths.

## 6. Blockers and limits

**No Clerk test identity and no preview `DATABASE_URL`.** This is the one
material gap. Eight of the nine tools resolve an athlete record, so they cannot
be rendered populated in this environment, and the axe pass over their populated
states is skipped with that reason rather than run against mock data. What the
suite does assert for them is that every route resolves, that no nested workflow
or alias broke, and — when `CLERK_SECRET_KEY` is present — that an anonymous
visitor is redirected with no tool content in the response. Closing this gap
needs a Clerk test user and a preview database; nothing in the code is waiting
on a change.

**The Highlight Library was built without X search access.** Hashtag search on X
requires a login or an API credential this project does not have, so hashtags
were never used to find clips. Every one of the 16 entries (13 Hudl, 3 X) was
opened and read individually, none of them carries a hashtag, and rather than
ship a filter that would always return nothing, the page shows no hashtag
control and states why. All 16 play through the platform's own official embed,
loaded only when a viewer asks for it. Metadata is recorded as the source states
it, with `identityConfidence` distinguishing what the source page asserts from
what the posting account merely claims. Maintenance, recheck cadence and
takedown handling are in `docs/HIGHLIGHT_LIBRARY_MAINTENANCE.md`.

**Not attempted, by instruction.** No deployment, no merge, no DNS change, no
payment activation, and no email or DM sent. Live Stripe checkout remains
disabled and both demo/operator flags remain off.

## 7. Rollback

The branch is additive and every commit is independently revertable. Reverting
`43f8693` alone restores the previous navigation while leaving the functional
repairs in place, because the compatibility registry keeps the old hrefs
resolving either way. No migration was added, so there is no database state to
undo.

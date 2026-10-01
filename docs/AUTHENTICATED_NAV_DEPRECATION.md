# Authenticated navigation deprecation

**Date:** 2026-09-04  
**Rule:** Do not delete database records or working functionality because a route left production navigation. Bookmarks use redirects or remain live. Football import and migrations 0028/0029 were not rerun.

Secrets of Athleticism is **not** in production navigation: it is an ecosystem catalog entry (`near-term`) with no integrated athlete route.

Ecosystem Vision Map (`/ecosystem-demo`) is a public future-state mock, not a production-ready authenticated module. The URL stays; it is not in athlete nav.

## Deprecation table

| Old route / component | Replacement | Redirect or removal | Data impact |
| --- | --- | --- | --- |
| `AthleteProductNav` horizontal chip list (Overview, Recruiting Board, Weekly Plan, FitMap, Progress, Intelligence, Passport, Journey, Support Team) | Same `DashboardChrome` + `DashboardHeader` hamburger menu (desktop and mobile) | Navigation replacement only | None |
| Nav: Overview `/dashboard` | Home `/dashboard` (concise command center) | Same URL | None |
| Nav: Recruiting Board `/dashboard/recruiting-board` | Recruiting FitMap `/dashboard/recruiting-fitmap`; board build remains a FitMap feature | **Keep live URL** (intake/build). Removed from top nav only | None — sessions, Best 25, drafts unchanged |
| Nav: Weekly Plan `/dashboard/recruiting-board/plan` | FitMap related feature “Weekly Plan” | **Keep live URL**. Removed from top nav. Missing `?session=` now sends FitMap, not Setup | None |
| Nav: Progress `/dashboard/progress` | Athlete Graph `/dashboard/athlete-graph` | **Keep live URL**. Removed from top nav | None |
| Nav: Athlete Journey `/dashboard/journey` | Not in the production IA | **Keep live URL**. Removed from top nav | None |
| Nav: Support Team `/dashboard/support-team` | Not in the production IA | **Keep live URL**. Removed from top nav | None |
| Nav: Passport `/dashboard/passport` | Not production-ready (`demo`) | **Keep live URL**. Hidden from production nav | None |
| Dashboard Home duplicate graph / autopilot / operator dump | Dedicated `/dashboard/athlete-graph` and `/dashboard/autopilot`; operator/demo/GTM/pilot/deployment stay at existing URLs | Removed from customer Home only | None — queries still run on module routes |
| Operator tools `<details>` on `/dashboard` | Existing `/dashboard/demo`, `/dashboard/pilot-proof`, `/dashboard/gtm-proof`, `/dashboard/deployment` | Hidden from customer Home and athlete nav | None |
| Dashboard footer “Experience” → `/demo` | Privacy / Terms / Settings | Footer link removal ( `/demo` stays live) | None |
| FitMap shell duplicate `RecruitingBoardNav` | FitMap subnav + Best 25 / Weekly Plan / Message Studio as related features | Component remains on board/drafts/plan/start | None |
| FitMap “Guided beta” / `guided-demo` badges in athlete UI | Planning-aid copy already on FitMap | Customer-visible badge removed; internal `FEATURE_READINESS` catalog unchanged | None |
| Setup legal banner showing `LEGAL_CONFIGURATION_ERROR` | Distinct legal surface state (customer copy only) | Presentation only | None |
| Missing Settings destination | Additive `/dashboard/settings` | New route | None |
| Missing Autopilot destination | Additive `/dashboard/autopilot` | New route (same Autopilot tables) | None |
| Missing Athlete Graph destination | Additive `/dashboard/athlete-graph` | New route (same graph reads) | None |
| `/dashboard/fitmap` | `/dashboard/recruiting-fitmap` | Existing bookmark redirect | None |
| `/dashboard/recruiter-map` | `/dashboard/recruiting-board` | Existing bookmark redirect | None |
| Recruiting FitMap program/college URLs | Unchanged (`/programs/[programId]`, `/colleges/[publicKey]`) | **Preserve** | 900-program universe untouched |
| Secrets of Athleticism | None (not integrated) | Omitted from nav | None |
| `/ecosystem-demo` | None in authenticated nav | **Keep live URL**; omitted from athlete nav | None |
| Drafts/plan missing session → `/dashboard/setup` | `/dashboard/recruiting-fitmap` | Redirect change (not a data delete) | None |

## Production athlete information architecture

**Superseded 2026-09-06.** The grouped hamburger IA below was replaced by one
customer tool registry rendered as a persistent desktop sidebar and a compact
mobile drawer. The change is authorized by the narrow refactor carve-out in
`docs/FOOTBALL_BETA_DEVELOPMENT_RULES.md`. The rule at the top of this document
is unchanged: nothing was deleted, and every route below is still live.

Source of truth: `ATHLETE_TOOL_NAV` in `src/lib/athlete-houze/athlete-nav.ts`.

### Current (2026-09-06)

| # | Destination | Path | Notes |
| --- | --- | --- | --- |
| 1 | Home | `/dashboard` | One suggested next action, projected from Autopilot |
| 2 | Recruiting Board | `/dashboard/recruiting-board/board` | Needs a validated `?session=`; falls back to `/dashboard/recruiting-board` |
| 3 | Recruiting FitMap | `/dashboard/recruiting-fitmap` | Session-aware; opens the college search |
| 4 | Athlete Graph | `/dashboard/athlete-graph` | Profile / Evidence / Progress |
| 5 | Intelligence | `/dashboard/intelligence` | Findings / Evidence / Trends |
| 6 | Athlete Passport | `/dashboard/passport` | Owner-authorized workspace, no longer `demo` |
| 7 | AI Autopilot | `/dashboard/autopilot` | Today / Plan / History |
| 8 | Parent/Coach Board | `/dashboard/support-team` | Reviews / Tasks / Members |
| 9 | Highlight Library | `/dashboard/highlights` | Curated public Hudl and X film |
| — | Settings | `/dashboard/settings` | Account utility, rendered apart from the tools |

Board and FitMap own disjoint active-route prefixes, so opening the board no
longer highlights FitMap.

### Previous (2026-09-04), superseded

| Group | Destination | Path |
| --- | --- | --- |
| Home | Home | `/dashboard` |
| My Athlete | Profile | `/dashboard/profile` |
| My Athlete | Athlete Graph | `/dashboard/athlete-graph` |
| Development | Autopilot | `/dashboard/autopilot` |
| Development | Intelligence | `/dashboard/intelligence` |
| Recruiting | Recruiting FitMap | `/dashboard/recruiting-fitmap` |
| Settings | Settings | `/dashboard/settings` |

### Reinstated to customer navigation on 2026-09-06

These were previously hidden. Each is now a direct destination; no route,
redirect, or record changed to make that happen.

| Destination | Previous state | Data impact |
| --- | --- | --- |
| Recruiting Board | Hidden ("Build board"); collapsed into FitMap | None |
| Best 25 board document | Hidden; reachable only from the build flow | None |
| Athlete Passport | Hidden as `demo` | None — now reads the real saved passport |
| Parent/Coach Board (was Support Team) | Hidden | None — now reads the existing stakeholder tables |

### Left out of customer navigation on 2026-09-06

Routes stay live for bookmarks and as nested workflows of a retained tool.

| Destination | Path | Reachable from |
| --- | --- | --- |
| Build board | `/dashboard/recruiting-board` | Recruiting Board fallback |
| Message Studio | `/dashboard/recruiting-board/drafts` | Recruiting Board |
| Weekly Plan | `/dashboard/recruiting-board/plan` | Recruiting Board |
| Profile | `/dashboard/profile` | Athlete Graph → Profile |
| Progress | `/dashboard/progress` | Athlete Graph → Progress |
| Family summary | `/dashboard/parent-summary` | Parent/Coach Board |
| Athlete Journey | `/dashboard/journey` | Direct URL |
| Proof Sprint | `/dashboard/proof-sprint` | Conditional, for an existing case |

Proof Sprint specifically **left** customer navigation: it is a fulfillment
surface for people who already have a case, not a product tab. Existing
commitments stay reachable and no case data was touched.

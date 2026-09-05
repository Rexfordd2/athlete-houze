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

| Group | Destination | Path |
| --- | --- | --- |
| Home | Home | `/dashboard` |
| My Athlete | Profile | `/dashboard/profile` |
| My Athlete | Athlete Graph | `/dashboard/athlete-graph` |
| Development | Autopilot | `/dashboard/autopilot` |
| Development | Intelligence | `/dashboard/intelligence` |
| Recruiting | Recruiting FitMap | `/dashboard/recruiting-fitmap` |
| Settings | Settings | `/dashboard/settings` |

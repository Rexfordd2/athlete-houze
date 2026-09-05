# Route and Navigation Map

**Updated:** 2026-09-04  
**Product rule:** Authenticated athlete-facing recruiting name is **Recruiting FitMap**. Public marketing still uses **Recruiting Board** for `/recruiting-board`.

Deprecation table (old → replacement → redirect/removal → data impact): `docs/AUTHENTICATED_NAV_DEPRECATION.md`.

## Status legend (`SurfaceStatus`)

| Status | Meaning |
|--------|---------|
| `demo` | Explicitly labeled Demo; fictional or mock UX |
| `live_beta` | Working private-pilot / live-beta surface |
| `future` | Not linked until a live route exists |
| `internal` | Operator/demo tooling — not in athlete nav |

## Athlete product navigation

Same hamburger on desktop and mobile, rendered by `AthleteProductNav` in `DashboardHeader` (`DashboardChrome`). Best 25 (`/dashboard/recruiting-board/board`) keeps minimal chrome (no hamburger) for Worker CPU.

| Group | Label | Path | Status | Notes |
|-------|-------|------|--------|-------|
| Home | Home | `/dashboard` | `live_beta` | Concise command center |
| My Athlete | Profile | `/dashboard/profile` | `live_beta` | |
| My Athlete | Athlete Graph | `/dashboard/athlete-graph` | `live_beta` | |
| Development | Autopilot | `/dashboard/autopilot` | `live_beta` | |
| Development | Intelligence | `/dashboard/intelligence` | `live_beta` | |
| Recruiting | Recruiting FitMap | `/dashboard/recruiting-fitmap` | `live_beta` | Session-aware (`?session=`). Canonical recruiting product. |
| Settings | Settings | `/dashboard/settings` | `live_beta` | Signed-in users without an athlete can still open Settings |

**Not in production athlete nav** (URLs stay live for bookmarks / FitMap features): Build board, Weekly Plan, Best 25, Progress, Journey, Support Team, Passport (`demo`).

**Omitted (not production-ready athlete destinations):** Secrets of Athleticism (ecosystem catalog only), Ecosystem Vision Map (`/ecosystem-demo` stays public).

**Excluded from athlete chrome:** Founder Tools, Demo, Pilot Proof, GTM, Deployment, Opportunity Profile, FitMap research, college coverage.

Source of truth: `src/lib/athlete-houze/athlete-nav.ts` (`ATHLETE_NAV_GROUPS` / `ATHLETE_NAV_PRESERVED`).

## Recruiting FitMap + board sub-routes (preserved)

| Path | Role |
|------|------|
| `/dashboard/recruiting-fitmap` | Recruiting FitMap hub |
| `/dashboard/recruiting-fitmap/colleges` | Browse All Colleges (900-program universe) |
| `/dashboard/recruiting-fitmap/colleges/[publicKey]` | Normalized college URL |
| `/dashboard/recruiting-fitmap/programs/[programId]` | Normalized program URL |
| `/dashboard/recruiting-fitmap/shortlist` | Shortlist |
| `/dashboard/recruiting-fitmap/compare` | Compare |
| `/dashboard/recruiting-board` | Intake / build board (FitMap related feature) |
| `/dashboard/recruiting-board/board` | Best 25 |
| `/dashboard/recruiting-board/drafts` | Message Studio |
| `/dashboard/recruiting-board/plan` | Weekly Plan |
| `/dashboard/recruiting-board/review/[sessionId]` | Coach review (flag-gated) |

FitMap related links: `FITMAP_RELATED_LINKS`. Board subnav: `RecruitingBoardNav` (preserves `?session=`). Missing `?session=` on drafts/plan redirects to Recruiting FitMap.

## Legacy redirects (bookmarks keep working)

| From | To | Query preserved |
|------|-----|-----------------|
| `/dashboard/recruiter-map` | `/dashboard/recruiting-board` | `session`, `new` only |
| `/dashboard/fitmap` | `/dashboard/recruiting-fitmap` | `session`, `new`, optional program id |
| `/dashboard/demand-crm` | `/founder/demand-crm` | — |

Helpers: `buildRecruiterMapRedirectTarget`, `buildFitMapAliasTarget` in `athlete-nav.ts`.

## Demo / internal surfaces

| Path | Status | Purpose |
|------|--------|---------|
| `/demo/contact-tools` | `demo` / `internal` | Former Recruiter Map value experience. Explicit Demo banner. Not in athlete nav. |
| `/dashboard/demo` | `internal` | Operator demo dashboard (`requireOperatorUiPage`) |
| `/founder/demand-crm` | `internal` | Founder Tools |

## Public / marketing navigation

`SystemNav` (PageShell / ecosystem / investor): Home · Demo · Passport · Recruiting Board · Ecosystem · Investors.

No Recruiter Map link. No Demand CRM.

## Naming rule

- Authenticated athlete-facing recruiting product name: **Recruiting FitMap**
- Public lead-magnet / marketing name for `/recruiting-board`: **Recruiting Board**
- Best 25 remains a FitMap-related feature, not a top-nav item
- Ecosystem module IDs may still use historical `recruiter-map` keys
- Do not present fictional Demo schools as `live_beta`
- Do not expose internal filesystem paths, `placeholder-v1`, `guided-demo`, raw feature flags, or operator configuration codes in athlete UI

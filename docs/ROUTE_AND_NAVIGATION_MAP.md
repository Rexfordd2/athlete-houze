# Route and Navigation Map

**Updated:** 2026-07-14  
**Product rule:** Athlete-facing recruiting product name is **Recruiting Board** only.

## Status legend (`SurfaceStatus`)

| Status | Meaning |
|--------|---------|
| `demo` | Explicitly labeled Demo; fictional or mock UX |
| `live_beta` | Working private-pilot / live-beta surface |
| `future` | Not linked until a live route exists |
| `internal` | Operator/demo tooling — not in athlete nav |

## Athlete product navigation

Rendered by `AthleteProductNav` in the dashboard header (`DashboardHeader`).

| Label | Path | Status | Notes |
|-------|------|--------|-------|
| Overview | `/dashboard` | `live_beta` | Command Center |
| Recruiting Board | `/dashboard/recruiting-board` | `live_beta` | Session-aware (`?session=`) |
| Weekly Plan | `/dashboard/recruiting-board/plan` | `live_beta` | Session-aware |
| Recruiting FitMap | `/dashboard/recruiting-fitmap` | `live_beta` | Session-aware. Guided readiness until persistence/ownership checks pass. Legacy `/dashboard/fitmap` redirects here. |
| Passport | `/dashboard/passport` | `demo` | Mock / value UX |
| Athlete Journey | `/dashboard/journey` | `live_beta` | Floor/Gap/Edge overview + Strategy Lab |

**Not in athlete nav yet** (no live dedicated route): Progress, Support Team. Support-team review remains on the board page.

**Excluded from athlete chrome:** Founder Tools, Pilot Proof, GTM, Deployment, Opportunity Profile.

Source of truth: `src/lib/athlete-houze/athlete-nav.ts`.

## Recruiting Board sub-routes (preserved)

| Path | Role |
|------|------|
| `/dashboard/recruiting-board` | Intake / start |
| `/dashboard/recruiting-board/board` | Best 25 |
| `/dashboard/recruiting-board/drafts` | Draft Center |
| `/dashboard/recruiting-board/plan` | Weekly Plan |
| `/dashboard/recruiting-board/review/[sessionId]` | Coach review (flag-gated) |

In-product subnav: `RecruitingBoardNav` (preserves `?session=`).

## Legacy redirects (bookmarks keep working)

| From | To | Query preserved |
|------|-----|-----------------|
| `/dashboard/recruiter-map` | `/dashboard/recruiting-board` | `session`, `new` only |
| `/dashboard/demand-crm` | `/founder/demand-crm` | — |

Helper: `buildRecruiterMapRedirectTarget` in `athlete-nav.ts`.

## Demo / internal surfaces

| Path | Status | Purpose |
|------|--------|---------|
| `/demo/contact-tools` | `demo` / `internal` | Former Recruiter Map value experience + contact-lake preview. Explicit Demo banner. Not in athlete nav. |
| `/founder/demand-crm` | `internal` | Founder Tools (marketing footer only) |

## Public / marketing navigation

`SystemNav` (PageShell / ecosystem / investor): Home · Demo · Passport · Recruiting Board · Ecosystem · Investors.

No Recruiter Map link. No Demand CRM.

## Naming rule

- Athlete-facing product name for recruiting: **Recruiting Board**
- Ecosystem module IDs may still use historical `recruiter-map` keys
- Do not present fictional Demo schools as `live_beta`
- Do not expose internal filesystem paths (`.data/`, engine work roots) in UI

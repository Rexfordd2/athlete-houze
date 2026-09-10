# Route and Navigation Map

**Updated:** 2026-09-06  
**Product rule:** Both recruiting tools are now named directly in authenticated navigation — **Recruiting Board** for the ranked school-target document and **Recruiting FitMap** for college search, shortlist, and compare. Public marketing still uses **Recruiting Board** for `/recruiting-board`.

Deprecation table (old → replacement → redirect/removal → data impact): `docs/AUTHENTICATED_NAV_DEPRECATION.md`.

## Status legend (`SurfaceStatus`)

| Status | Meaning |
|--------|---------|
| `demo` | Explicitly labeled Demo; fictional or mock UX |
| `live_beta` | Working private-pilot / live-beta surface |
| `future` | Not linked until a live route exists |
| `internal` | Operator/demo tooling — not in athlete nav |

## Athlete product navigation

One registry, two presentations, no second tool menu:

- **Persistent labeled sidebar** at `lg` and wider (`AthleteToolSidebar`)
- **Compact drawer** below `lg` (`AthleteToolDrawer`), keyboard-operable with focus trapping and Escape

Both render from `ATHLETE_TOOL_NAV` in `src/lib/athlete-houze/athlete-nav.ts`, which also supplies the chrome titles in `DashboardHeader`, so a menu label and a page title cannot drift.

Best 25 (`/dashboard/recruiting-board/board`) keeps minimal chrome for Worker CPU — no sidebar, no `useSearchParams` boundary, no prefetch — but renders the drawer at every width, so every tool stays reachable on that route. The drawer reads the validated session selector from the URL only when it opens.

| # | Label | Path | Status | Notes |
|---|-------|------|--------|-------|
| 1 | Home | `/dashboard` | `live_beta` | One suggested next action, projected from Autopilot |
| 2 | Recruiting Board | `/dashboard/recruiting-board/board` | `live_beta` | Needs a validated `?session=`; without one, navigates to `/dashboard/recruiting-board` |
| 3 | Message Studio | `/dashboard/recruiting-board/drafts` | `live_beta` | Session-aware. Direct entry without `?session=` resumes the one authorized session, or offers a picker / empty state |
| 4 | Recruiting FitMap | `/dashboard/recruiting-fitmap` | `live_beta` | Session-aware (`?session=`); opens the college search |
| 5 | Athlete Graph | `/dashboard/athlete-graph` | `live_beta` | Profile / Evidence / Progress; owns `/dashboard/profile` and `/dashboard/progress` active states |
| 6 | Intelligence | `/dashboard/intelligence` | `live_beta` | Findings / Evidence / Trends; no `?role=` switcher |
| 7 | Athlete Passport | `/dashboard/passport` | `live_beta` | Owner-authorized workspace (was `demo`) |
| 8 | AI Autopilot | `/dashboard/autopilot` | `live_beta` | Today / Plan / History |
| 9 | Parent/Coach Board | `/dashboard/support-team` | `live_beta` | Reviews / Tasks / Members; owns `/dashboard/parent-summary` active state |
| 10 | Highlight Library | `/dashboard/highlights` | `live_beta` | Curated public Hudl and X film; no athlete data |
| — | Settings | `/dashboard/settings` | `live_beta` | Account utility, rendered apart from the tools. Signed-in users without an athlete can still open it |

Recruiting Board and Recruiting FitMap own **disjoint** active-route prefixes, so opening the board never highlights FitMap.

**Preserved but not promoted** (`ATHLETE_NAV_COMPAT`, aliased as `ATHLETE_NAV_PRESERVED`) — live URLs, reachable as nested workflows of a retained tool: Build board, Weekly Plan, Profile, Progress, Family summary, Athlete Journey, Proof Sprint.

**Omitted (not production-ready athlete destinations):** Secrets of Athleticism (ecosystem catalog only), Ecosystem Vision Map (`/ecosystem-demo` stays public).

**Excluded from athlete chrome:** Founder Tools, Demo, Pilot Proof, GTM, Deployment, Opportunity Profile, FitMap research, college coverage, Proof Sprint cases.

Source of truth: `src/lib/athlete-houze/athlete-nav.ts`. `ATHLETE_NAV_GROUPS` is now a derived view of that registry rather than a separate menu. Deprecation history: `docs/AUTHENTICATED_NAV_DEPRECATION.md`.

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

FitMap tabs: Explore / Shortlist / Compare. The promotional Overview hub is no longer part of the normal journey; the root renders the college-search surface. Board subnav: `RecruitingBoardNav` (preserves `?session=`). Missing `?session=` on Weekly Plan still redirects to Recruiting FitMap. Missing `?session=` on Message Studio resumes the one authorized session or shows a session picker / empty state — it does not redirect to FitMap.

## Highlight Library

| Path | Role |
|------|------|
| `/dashboard/highlights` | Curated public football film; filters and results lead, selected clip is `?clip=<id>` |

Curated public Hudl and X highlight reels. Reads no athlete data, no session, and no database — sign-in is enforced at the edge for `/dashboard/*` and nothing further is gated. Embeds load only on interaction, through each platform's own player, with one active player and a source-link fallback. Curation and takedown procedure: `docs/HIGHLIGHT_LIBRARY_MAINTENANCE.md`.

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

- Authenticated school-target document: **Recruiting Board** (`/dashboard/recruiting-board/board`)
- Authenticated college search, shortlist, and compare: **Recruiting FitMap**
- Public lead-magnet / marketing name for `/recruiting-board`: **Recruiting Board**
- Best 25 is the board document itself, now a direct navigation destination
- Ecosystem module IDs may still use historical `recruiter-map` keys
- Do not present fictional Demo schools as `live_beta`
- Do not expose internal filesystem paths, `placeholder-v1`, `guided-demo`, raw feature flags, or operator configuration codes in athlete UI

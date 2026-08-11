# Cursor Handoff — MVP Static Shell

**Branch:** `feat/mvp-static-shell`  
**Date:** 2026-07-07 (RC-4A customer-facing MVP cleanup)  
**Scope:** Static MVP shell, ecosystem map, DB-free public routes, safety tests, guided demo value layer

---

## RC-4C — Football Opportunity Graph QA + Customer MVP Cleanup (2026-07-07)

**Scope:** QA football contact engine outputs, polish Recruiter Map integration, complete demo loop, update docs. No new features.

### Football Opportunity Graph verified

- `tools/football-contact-engine/` — 55 orgs, 55 contacts, 24 opportunities
- 16 Python tests passed
- Google Sheets and NIL Roster exports generated
- `import_report.md` expanded with level/type/geography counts and safety posture

### Customer-facing MVP (unchanged from RC-4A)

1. Athlete Passport  
2. Readiness Gaps  
3. 7-Day Autopilot Plan  
4. Recruiter Map  
5. Football Opportunity Graph  
6. Recruiter Contact Engine  
7. Coach Outreach Drafts  
8. Parent/Coach Summary  
9. Ecosystem Vision Map  
10. Investor Package  

### Recruiter Map polish (`/dashboard/recruiter-map`)

- Football Opportunity Graph CTA
- Contact Directory preview with level filters
- Selected contact detail panel with confidence, contact_allowed, source link
- Draft-only outreach in detail panel — no send button
- Required safety copy on page

### Demo loop (`/demo` → AthleteValueLoop)

9 steps: athlete info → graph → momentum → 7-day plan → passport → recruiter map → opportunity graph → outreach draft → parent summary

### Ecosystem demo

- `demand-crm` filtered from customer-facing mind map and roadmap (founder/internal data remains in canonical module list)

---

## RC-4A — Remove Demand CRM from customer-facing MVP (2026-07-07)

**Decision:** Demand CRM is founder/operator infrastructure, not customer value.

Demand CRM has been removed from the customer-facing MVP. It may remain as founder/internal infrastructure at `/founder/demand-crm`, but the athlete-facing product now centers on Passport, readiness, Recruiter Map, Football Opportunity Graph, and draft-only outreach.

### Customer-facing MVP focus

1. Athlete Passport  
2. Readiness Gaps  
3. 7-Day Autopilot Plan  
4. Recruiter Map  
5. Football Opportunity Graph / Contact Engine  
6. Coach Outreach Drafts  
7. Parent/Coach Summary  
8. Ecosystem Vision Map  
9. Investor Package  

### Nav (public)

Home · Demo · Passport · Recruiter Map · Ecosystem · Investors  
Optional footer: **Founder Tools** → `/founder/demand-crm`

### Canonical system stack (10 modules)

**Core engine:** Athlete Graph, Momentum Scores, Autopilot Plan  
**Workflow surfaces:** Athlete Passport, Recruiter Map, Football Opportunity Graph, Recruiter Contact Engine, Coach Outreach Drafts  
**Vision & proof:** Ecosystem Demo, Investor Package  

### Routes changed

| Route | Change |
|-------|--------|
| `/founder/demand-crm` | **New** — founder/internal Demand CRM mock |
| `/dashboard/demand-crm` | Redirects to `/founder/demand-crm` |
| `/dashboard` | Added to public MVP route list |
| Customer nav / route cards | Demand CRM removed; recruiter-map surfaces expanded |

### Required public routes (tests)

`/`, `/demo`, `/demo/walkthrough`, `/dashboard`, `/dashboard/passport`, `/dashboard/recruiter-map`, `/ecosystem-demo`, `/investor-package`, `/api/healthz`

---

## RC-4B — Football Opportunity Contact Engine (2026-07-07)

**Built:** Source-linked Football Opportunity Graph tool at `tools/football-contact-engine/`

### What was built

- Python CLI package: Football Opportunity Contact Engine (internal name: football-contact-engine)
- Customer-facing concept: **Football Opportunity Graph** / Recruiter Contact Engine
- Normalized data model: organizations, contacts, opportunities
- Expandable source registry + 14 discovery adapters
- Verified starter pack (50+ orgs, 50+ contacts, 20+ opps) without live crawling
- CSV exports for Google Sheets and NIL Roster
- Safety docs: outreach rules, public use policy, contact data safety
- Recruiter Map UI preview with opportunity level filters

### Commands

```bash
cd tools/football-contact-engine
python -m pip install -r requirements.txt
python run.py --print-source-registry
python run.py --write-verified-starter-pack
python run.py --export-google-sheets
python run.py --export-nil-roster
python run.py --starter-run
python run.py --live-run --scope all --render-js --delay 2
python -m pytest -q
```

### Output files

`tools/football-contact-engine/outputs/`:

- `discovered_organizations.csv`
- `football_contacts.csv`
- `football_opportunities.csv`
- `manual_review.csv`
- `run_log.csv`
- `source_coverage_summary.csv`
- `nil_roster_school_directory.csv`
- `nil_roster_football_contacts.csv`
- `google_sheets_contacts.csv`
- `google_sheets_opportunities.csv`
- `import_report.md`
- `football_opportunity_engine.zip`

### Starter pack

- 50+ source-linked organizations across college, high school, youth/flag, adult/rec, semi-pro, international
- 50+ contact rows (staff directories, contact forms — no invented real emails)
- 20+ opportunity rows (recruiting, registration, tryouts, camps)
- 1 clearly marked fictional sample row (`Sample Demo Football Club`)

### Manual review

Failures (robots blocked, JS required, fetch errors, no official search match) go to `manual_review.csv` with `attempted_url` and `reason`.

### NIL Roster import

Import `nil_roster_school_directory.csv` (organizations) and `nil_roster_football_contacts.csv` (contacts).

### Recruiter Map integration

`/dashboard/recruiter-map` shows Football Opportunity Graph CTA, Contact Directory preview, level filters, and copyable individual-only outreach drafts. Static subset in `src/lib/athlete-houze/football-opportunity-graph.ts`.

### Safety constraints

- No email/SMS sending
- No private minor or parent data
- No invented real emails
- robots.txt respected
- Every trusted row has `source_url`
- UI copy: "Coverage pass starter data. Verify before use. No email is sent."

### Remaining warnings

- Live crawl is coverage pass 1 — not globally complete
- JS-render pages (e.g. NFL FLAG finder) may require manual review without headless browser
- Search enrichment requires API keys in environment
- Pro team pages do not guarantee unsolicited athlete acceptance
- International pages may need translation review

---

### What athletes can do now

1. Enter rough athlete details (or use sample athlete) — local state only, no PII collection
2. See live passport preview with readiness scores and momentum ring
3. Get recruiting-readiness and sponsor-readiness checks with transparent category breakdowns
4. Generate a 7-day Autopilot action plan (copyable)
5. Build a football recruiting target-board starter (fictional schools)
6. Draft coach outreach message (draft-only, human-reviewed)
7. Copy proof asset checklist and parent/coach-safe summary
8. Walk the full athlete loop on `/demo` via stepper UI

### Generated outputs

- `parentCoachSummaryText` — parent/coach-safe snapshot
- `sevenDayPlanText` — 7-day Autopilot plan
- `proofChecklistText` — missing vs captured proof assets
- `coachOutreachDraftText` — draft-only outreach with follow-up days
- `targetBoardStarterText` — Reach/Fit/Developmental/Local tiers (fictional)
- `followUpChecklistText` — human-reviewed follow-up reminders
- `focusGroupQuestionsText` / `focusGroupTemplateText` — Demand CRM discovery templates

### What remains mock / future

| Feature | Label |
|---------|-------|
| Passport builder, readiness checks, 7-day plan, outreach drafts | **Usable now** |
| Athlete Graph snapshot, Momentum scores, Recruiter Map starter | **Guided demo** |
| Demand CRM pipeline, stakeholder orbit | **Mock data** |
| Live coach contacts, auto-email, live AI, DB storage | **Future-state** |

### Routes changed

| Route | Change |
|-------|--------|
| `/demo` | Added `AthleteValueLoop` — guided athlete loop high on page + "What you can do today" |
| `/dashboard/passport` | `PassportValueExperience` — input panel, live preview, copy actions |
| `/dashboard/recruiter-map` | `RecruiterMapValueExperience` — input-driven target board + outreach drafts |
| `/dashboard/demand-crm` | Focus group signals, sample feedback cards, copy templates |

### New files

- `src/lib/athlete-houze/readiness-labels.ts`
- `src/lib/athlete-houze/value/demo-athlete-input.ts`
- `src/lib/athlete-houze/value/compute-athlete-readiness.ts`
- `src/lib/athlete-houze/value/copyable-outputs.ts`
- `src/lib/athlete-houze/value/value-layer.test.ts`
- `src/components/athlete-houze/value/*` — input panel, copy card, passport/recruiter/demo loop

### Safety constraints preserved

- Momentum, not magic. No guarantees.
- Draft-only outreach. Human-reviewed. No email/SMS sending.
- Fictional sample schools only on Recruiter Map.
- Not yet proven labels on Demand CRM metrics and focus group signals.
- No auth, DB storage, live AI, scraping, or real contact enrichment.
- Banned claims scan passes on all copyable outputs.

### Commands run

| Command | Result |
|---------|--------|
| `npm run lint` | PASS |
| `npm run test` | PASS (363 tests) |
| `npm run typecheck` | PASS |
| `npm run build` | PASS |
| `npm run demo:smoke` | PASS (0 failures) |
| `npm run predeploy:check` | PASS |
| `npm run launch:check` | 3/4 PASS — build step hit concurrent-build lock when run immediately after standalone build |

### Remaining warnings

- `/dashboard` Command Center remains DB-backed and operator-focused
- Recruiter Map schools are fictional — athletes must replace with real research
- Clipboard copy may fall back to manual textarea on older browsers
- `external:qa` skipped locally without `SITE_URL`

**First route to open:** `/demo` — then test `/dashboard/passport` and `/dashboard/recruiter-map`

---

## RC-2 Visual Redesign Polish (2026-07-06)

### 1. Source/runtime finding

**Did mismatch exist?** Partially. No `MvpRouteShell` or competing text-panel page implementations were found. All nine canonical routes delegate to visual-first components. The review warning came from **layout stacking** (large `PageShell`/`DashboardHeader`, `py-8`, `min-h-[calc(100vh-12rem)]`, ambient gradients) pushing interactive content below the first viewport — not from stale route source.

**Files corrected:**
- `src/components/athlete-houze/PageShell.tsx` — `compactHeader`, `heroMode`
- `src/components/athlete-houze/MvpLandingPage.tsx`
- `src/components/athlete-houze/DemoHubPage.tsx`
- `src/components/athlete-houze/visual/*` — HeroSystemLoop, DemoExperience, PassportPreviewCard, RecruiterBoard, CrmPipelineVisual, SystemStackNodes, FeatureCard, AnimatedHeroSystem
- `src/components/ecosystem/EcosystemVisualExperience.tsx`, `ModuleNode.tsx`, `DetailDrawer.tsx`
- `src/app/dashboard/layout.tsx`, `src/app/ecosystem-demo/page.tsx`
- `DEPLOYMENT.md` — workers.dev demo URL emphasis

**Verification:** Deleted `.next` → `npm run build` (pass). Built HTML contains hero hook (`Train, prove, get seen`), `MVP Simulation`, passport mock screen, ecosystem inspect hints.

---

### 2. Above-the-fold improvements

| Route | Changes |
|-------|---------|
| `/` | Removed `min-h` empty viewport; mobile loop-first; `HeroSystemLoop` floating state cards; compact hero header; CTAs in first viewport |
| `/demo` | Journey loop top; role selector + tabpanel below; compact PageShell; "See it working together" CTA in fold |
| `/dashboard/passport` | `-mt-2` spacing; `PassportPreviewCard productScreen` immediately below header |
| `/dashboard/recruiter-map` | Above-fold grid: Passport→Map flow + selected school preview + compact timeline |
| `/dashboard/demand-crm` | Larger stakeholder orbit (320px); clickable orbit nodes; pipeline stage signal animation |
| `/ecosystem-demo` | Tighter header; persistent "Click a node" banner; drawer-open indicator in header |

---

### 3. Route identity fixes

`DashboardHeader` route map unchanged (already correct). Page titles:
- `/dashboard` → Command Center
- `/dashboard/passport` → Athlete Passport
- `/dashboard/recruiter-map` → Recruiter Map
- `/dashboard/demand-crm` → Demand Validation CRM
- `/ecosystem-demo` → Ecosystem Vision Map (metadata + h1)
- `/demo` → MVP Simulation
- `/demo/walkthrough` → Founder Demo Walkthrough
- `/investor-package` → Investor Package

---

### 4. Interaction and motion fixes

- **Explanatory:** HeroSystemLoop journey hints, DemoJourneyLoop, PassportToRecruiterFlow, CRM pipeline/orbit signal lines, recruiter tier bar fill
- **Reduced decorative:** Removed ambient blur orbs from AnimatedHeroSystem; replaced OpportunityUnlockVisual fake percentages with labeled mock signals; passport film tile one-shot highlight; orbit center pulse removed in favor of signal lines
- **Affordances:** Inspect/Learn More/Open chevrons on SystemStackNodes, FeatureCard, CRM orbit nodes, recruiter school cards, ecosystem ModuleNode

---

### 5. Accessibility/mobile fixes

- Mobile-first reorder on `/` (loop before headline) and `/demo` (journey before roles)
- Role tabs min 44px tap targets (`py-2.5`)
- `focus-visible:ring` on cards, links, orbit buttons, ecosystem section nav
- `aria-pressed`, `aria-expanded`, `aria-labelledby` on drawers
- `prefers-reduced-motion` fallbacks on all looping animations
- Horizontal scroll on loop timelines with `overflow-x-auto`

---

### 6. Safety/privacy audit

- No banned claims added; `safety.test.ts` passes
- OpportunityUnlockVisual no longer shows unlabeled percentage metrics
- Recruiter targets remain fictional with draft-only / human-reviewed labels
- No PII, secrets, or raw env in static routes or healthz payload
- `demo:smoke` privacy checks pass

---

### 7. Docs/deployment accuracy

- README already leads with MVP identity; Virtual Performance Campus marked legacy
- `DEPLOYMENT.md` updated: **share workers.dev only** until DNS fixed; apex not live
- `athletehouze.com` not presented as serving the app

---

### 8. Commands run

| Command | Result |
|---------|--------|
| `npm run lint` | PASS |
| `npm run test` | PASS (352 tests) |
| `npm run typecheck` | PASS |
| `npm run build` | PASS |
| `npm run demo:smoke` | PASS (0 failures) |
| `npm run predeploy:check` | PASS |
| `npm run launch:check` | PASS (6 passed, 1 skipped: external:qa — SITE_URL not set) |

---

### 9. Remaining warnings

- `/dashboard` (DB-backed Command Center) remains dense/operator-focused — out of RC-2 scope
- Ecosystem mind map on very small phones still requires scroll to see all nodes
- `external:qa` skipped locally without `SITE_URL` — run against workers.dev after deploy
- `OpportunityUnlockVisual` on `/` is below the fold (intentional secondary section)

**First route for final review:** `http://localhost:3000/` (or `https://athlete-houze.athlete-houze.workers.dev/`)

---

## What changed

### Demo walkthrough layer (2026-07-05)

- Added **`/demo/walkthrough`** — static read-only founder demo guide (audience selector, 8/15-min flows, talk tracks, safety reminders, feedback questions, objections, next-step checklist). No DB, no form submissions, no external calls.
- Added `src/lib/demo/static-walkthrough-data.ts` — canonical static walkthrough routes, safety copy, feedback questions (reuses `getDemoScript` / `getAudiencePitch`).
- Added `src/components/demo/StaticDemoWalkthroughPage.tsx` — client UI reusing `DemoWalkthrough`, `DemoScriptPanel`, `PageShell`, `SafetyBanner`.
- Created/updated docs:
  - `docs/FOUNDER_DEMO_SCRIPT.md` — 8/15-min scripts, per-audience versions, route order, objections, closing questions
  - `docs/DEMO_FEEDBACK_CAPTURE.md` — post-demo fields, pain score, WTP, trust barriers, no minor PII guidance
  - `docs/NEXT_10_DEMOS_PLAN.md` — first 10 demos, success/no criteria, CRM update workflow
- Extended `STATIC_MVP_ROUTE_PATHS`, `DEMO_HUB_ROUTES`, `EXTERNAL_DEMO_ROUTES` with `/demo/walkthrough`.

### Prior — static shell + safety sweep

- Created `src/lib/athlete-houze/` — canonical static data layer
- Created `src/components/athlete-houze/` — shared MVP UI components
- Replaced `/` campus homepage with MVP landing page
- Refactored `/ecosystem-demo`, `/demo`, `/investor-package` to static data
- Static mocks: `/dashboard/passport`, `/dashboard/recruiter-map`, `/dashboard/demand-crm`
- Extended `/api/healthz` — returns 200 without `DATABASE_URL`
- Updated dashboard nav (Home, Recruiter Map, Demand CRM)
- `src/lib/ecosystem/` re-exports from `athlete-houze` with legacy status mapping

### Safety sweep (2026-07-05)

- Expanded [`src/lib/athlete-houze/safety.ts`](../src/lib/athlete-houze/safety.ts):
  - `BANNED_CLAIMS`, `SAFE_LANGUAGE`, `containsBannedClaim`, `scanTextForBannedClaims`, `redactUnsafeDemoText`
- Added [`src/lib/athlete-houze/safety.test.ts`](../src/lib/athlete-houze/safety.test.ts) — comprehensive safety contract (modules, athlete types, routes, banned claims, recruiter map, CRM, investor, healthz)
- Extended recruiter map with `sourceUrl`, `consentStatus`, `lastVerified` safety fields
- Wired safety utility into `external-route-checks.ts`, `demo-smoke.ts`, `demo/types.ts`
- Updated `EXTERNAL_DEMO_ROUTES` to include `/`, `/ecosystem-demo`, `/dashboard/recruiter-map`, `/dashboard/demand-crm`
- Fixed healthz external QA to accept `appMode` (static) or `appEnv` (DB)
- Fixed investor external QA to match new `AthleteHouzeInvestorPage` safety banner

**Preserved:** Campus/R3F files (unused, not routed), DB-backed `/dashboard` routes, Cloudflare/OpenNext deployment infra.

---

## Public routes (no `DATABASE_URL` required)

| Route | Component / data |
|-------|------------------|
| `/` | `MvpLandingPage` |
| `/demo` | `DemoHubPage` |
| `/demo/walkthrough` | `StaticDemoWalkthroughPage` (read-only founder guide) |
| `/ecosystem-demo` | `AthleteHouzeEcosystemPage` (14 modules, journey loop) |
| `/investor-package` | `AthleteHouzeInvestorPage` |
| `/dashboard/passport` | `PassportValueExperience` (input-driven builder) |
| `/dashboard/recruiter-map` | `RecruiterMapValueExperience` (fictional target board) |
| `/dashboard/demand-crm` | `DemandCrmSummary` (mock pipeline + focus group templates) |
| `/api/healthz` | `buildStaticHealthPayload()` |

---

## Data source of truth

All route content reads from `src/lib/athlete-houze/` — no scattered ecosystem lists in pages.

---

## Quality gates

```bash
npm run lint
npm run typecheck
npm run test
npm run build
npm run demo:smoke
npm run predeploy:check
npm run launch:check
```

`demo:smoke` and `predeploy:check` pass without `DATABASE_URL`. DB checks are optional skips.

---

## Remaining (BUILD_ORDER)

- Steps 4–14: refine passport/graph/momentum/autopilot, align GTM mock
- Optional: remove unused campus/R3F dependencies
- Campus files remain in repo but are not routed

---

## Related docs

- [FOUNDER_DEMO_SCRIPT.md](./FOUNDER_DEMO_SCRIPT.md)
- [DEMO_FEEDBACK_CAPTURE.md](./DEMO_FEEDBACK_CAPTURE.md)
- [NEXT_10_DEMOS_PLAN.md](./NEXT_10_DEMOS_PLAN.md)
- [BUILD_ORDER.md](./BUILD_ORDER.md)
- [MVP_PHASE_PRD.md](./MVP_PHASE_PRD.md)
- [ECOSYSTEM_MAP.md](./ECOSYSTEM_MAP.md)
- [SAFETY_AND_TRUST_RULES.md](./SAFETY_AND_TRUST_RULES.md)

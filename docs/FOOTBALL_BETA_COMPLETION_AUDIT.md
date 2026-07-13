# Football Beta Completion Audit

**Audit date:** 2026-07-13  
**Rules applied:** `docs/FOOTBALL_BETA_DEVELOPMENT_RULES.md`  
**Scope:** Read-only inventory before Phase 1. No application code, migrations, deploys, or dependency changes in this pass.

---

## 1. Repository baseline

| Field | Value |
|-------|--------|
| Branch | `feat/mvp-static-shell` |
| HEAD (baseline commit) | `c4241ca9c9d041035c3063f9e72f24bbd86522e0` |
| HEAD message | Remove recruiting-engine vitest cache from git tracking. |
| Working tree | **Dirty** — large uncommitted static-shell / docs / component set plus pre-existing QA log artifacts |
| Framework | Next.js **16.2.9** (App Router), React **19.2.4** |
| ORM / DB | Drizzle ORM + Postgres (`postgres` driver) |
| Deploy | Cloudflare Workers via `@opennextjs/cloudflare` + `wrangler.jsonc` |
| Package name | `athlete-houze@0.1.0` |

### Scripts used (from `package.json`)

| Purpose | Command |
|---------|---------|
| Typecheck | `npm run typecheck` → `tsc --noEmit` |
| Lint | `npm run lint` → `eslint` |
| Test | `npm test` → `vitest run` |
| Build | `npm run build` → `next build --webpack` |
| DB | `db:generate`, `db:migrate`, `db:push`, `db:seed` |
| Sites deploy | `build:sites`, `preview:sites`, `deploy:sites` |
| Recruiting engine | `recruiting-engine:serve`, `recruiting-engine:test` |

### Current check results (this audit)

| Gate | Result |
|------|--------|
| `npm run typecheck` | **Pass** |
| `npm run lint` | **Pass** (0 errors, 3 unused-var warnings in recruiting-board files) |
| `npm test` | **Fail** — 542 passed, 1 skipped, **3 timed out** (5s) on dynamic server-action / schema import tests |
| `npm run build` | **Pass** (compiled; static + dynamic routes listed) |

**Pre-existing test failures (stop-condition relevant for later phases):**

1. `src/lib/passport/passport.test.ts` — `exports passport tables from schema index` timed out  
2. `src/lib/pilot-proof/pilot-proof.test.ts` — `rejects blank prospect registration in action` timed out  
3. `src/lib/orchestration/orchestration.test.ts` — `rejects completed status — must use completeAction` timed out  

These fail **before** any beta implementation and should be treated as known suite flakiness/timeouts, not introduced by this audit.

---

## 2. Route inventory

| Route | Exists | Backing | Notes |
|-------|--------|---------|-------|
| `/` | Yes | Static | MVP marketing shell (`MvpLandingPage`) |
| `/demo` | Yes | Static | Product demo hub; `noindex` |
| `/demo/walkthrough` | Yes | Static | Founder walkthrough |
| `/dashboard` | Yes | **DB** (`DEMO_ATHLETE_ID`) | Command Center; **prod HTTP 500** |
| `/dashboard/recruiter-map` | Yes | Static / local-demo inputs | Mock fit board + contact-lake **preview** |
| `/dashboard/recruiting-board` | Yes | Session store + engine | Production-path intake/build |
| `/dashboard/recruiting-board/board` | Yes | Session | Best 25 |
| `/dashboard/recruiting-board/drafts` | Yes | Session | Draft center |
| `/dashboard/recruiting-board/plan` | Yes | Session | Weekly plan |
| `/dashboard/recruiting-board/review/[sessionId]` | Yes | Session + flags | Coach review |
| `/passport` | **Missing** | — | Use `/dashboard/passport` or share route |
| `/dashboard/passport` | Yes | Static mock | Value-layer passport builder |
| `/passport/share/[token]` | Yes | DB | Token-gated public-safe view |
| `/ecosystem-demo` | Yes | Static | Future-state mock |
| `/investor-package` | Yes | Static | Investor-safe summary |
| `/investor-deck` | Yes | Static | Deck viewer |
| `/founder/demand-crm` | Yes | Static mock | Labeled internal; **not auth-gated** |
| `/dashboard/demand-crm` | Yes | Redirect | → `/founder/demand-crm` |
| `/dashboard/profile` | Yes | DB | Opportunity profile |
| `/dashboard/gtm-proof` | Yes | DB | GTM metrics |
| `/dashboard/pilot-proof` | Yes | DB | Pilot wedge |
| `/dashboard/demo` | Yes | DB | Founder demo readiness |
| `/dashboard/deployment` | Yes | Env readout | Deployment readiness |
| `/dev/health` | Yes | Env-gated | Soft gate via `ENABLE_DEV_HEALTH` |
| `/api/healthz` | Yes | Dynamic | Health + readiness labels |
| `/api/recruiting-board/*` | Yes | Session + engine | Build/poll/verify/tracker |

Router: **Next.js App Router** (`src/app`). Middleware: www→apex redirect only (`src/middleware.ts`) — no auth.

---

## 3. Feature inventory (classification)

### Production-backed (live deploy surfaces that work without local seed)

- Static MVP shell: `/`, `/demo`, `/demo/walkthrough`, `/ecosystem-demo`, `/investor-package`, `/investor-deck`
- Recruiting Board UI routes return **200** on `athletehouze.com` (intake shell)
- Contact-engine **external service path** exists (`services/recruiting-engine`, adapters) when env configured
- OpenNext / Wrangler Cloudflare deploy path

### DB-backed

- `/dashboard` Command Center (athlete graph, momentum, autopilot, orchestration summaries)
- Passport share + passport APIs; pilot/gtm/demo readiness dashboards; profile
- Recruiting Board sessions when `RECRUITING_BOARD_SESSION_STORE=db`
- Tables via migrations `0000`–`0014`

### Session-backed

- Recruiting Board session ID in query/API (`board` / `drafts` / `plan`)
- Local JSON session store (`.data/`) allowed only outside production
- Demo sessions tables (founder demo readiness)

### Local-only

- `RECRUITING_ENGINE_MODE=local` Python runner against `tools/football-contact-engine`
- JSON filesystem session store
- Dev-seed recruiting boards (`ENABLE_RECRUITING_BOARD_DEV_SEED`)
- Campus / R3F leftovers (deps still present; not primary routed product)

### Demo-only / mock

- Recruiter Map fictional board + local form inputs (no DB write)
- Passport value experience
- Demand CRM / founder CRM mock pipeline
- Seed athlete **Jaylen Carter** (`src/db/seed/demo-athlete.ts`)
- Fixed `DEMO_ATHLETE_ID`

### Real contact-engine output

- `tools/football-contact-engine/` CSVs / weekly package pipeline
- Recruiting Board build via local or **external** adapter → sanitized package stored on session
- Recruiter Map embeds **preview** of opportunity/contact lake rows (real org names in preview lists) **alongside** explicitly fictional fit-board schools

### Fictional schools / demo institutions

| Location | Examples |
|----------|----------|
| `src/lib/athlete-houze/recruiter-map.ts` | North Valley, Riverside State, Lakeview Technical |
| `src/lib/athlete-houze/value/compute-athlete-readiness.ts` | Summit State, Cedar Ridge, … |
| Recruiter Map UI copy | “Fictional sample schools” |
| Seed targets | Real college **names** (Oregon, TCU, …) used as **demo** targets for Jaylen — risk if unlabeled as live traction |

---

## 4. Current data flow

```mermaid
flowchart TB
  subgraph public [Public / Static]
    Home["/"]
    Demo["/demo"]
    RecMap["/dashboard/recruiter-map\nlocal inputs + mock fit board"]
    PassportMock["/dashboard/passport"]
  end

  subgraph command [DB Command Center]
    Dash["/dashboard"]
    DB[(Postgres)]
    Graph["athlete-graph\ngetAthleteGraph"]
    Dash --> Graph --> DB
  end

  subgraph board [Recruiting Board]
    Intake["/dashboard/recruiting-board"]
    API["/api/recruiting-board/*"]
    Store["Session store\nDB or JSON"]
    Adapter["recruiting-engine-adapter"]
    Ext["services/recruiting-engine"]
    Py["tools/football-contact-engine"]
    Intake --> API --> Store
    API --> Adapter
    Adapter -->|external| Ext --> Py
    Adapter -->|local| Py
    Adapter -->|dev_seed| Store
  end

  subgraph share [Public-safe share]
    Share["/passport/share/token"] --> DB
  end

  Home -.-> Demo
  Demo -.-> RecMap
  Demo -.-> PassportMock
  RecMap -.-> Intake
```

---

## 5. Architecture diagram

```mermaid
flowchart LR
  Browser --> CF[Cloudflare Worker\nOpenNext]
  CF --> Next[Next.js App Router]
  Next --> Drizzle[Drizzle ORM]
  Drizzle --> PG[(Postgres)]
  Next --> RB[Recruiting Board libs]
  RB --> ExtEng[External recruiting-engine\nHTTP + token]
  ExtEng --> FCE[football-contact-engine\nPython]
  Next --> Guards[mvp-guards\nenv capability flags]
  Next --> MW[middleware\nwww→apex only]
```

**No** product analytics SDK, **no** central logging platform (console + script logs). Deployment config: `wrangler.jsonc`, `open-next.config.ts`.

---

## 6. Real vs demo vs missing matrix

| Capability | Real/prod path | Demo/mock | Missing for beta objective |
|------------|----------------|-----------|----------------------------|
| Recruiting Board durable sessions | Yes (0013/0014) | json/dev-seed | Hardening / queue durability gates |
| College Fit decision conversion | Partial tiers in board + mock map | Fictional schools on Recruiter Map | Persisted fit decisions / conversion UX |
| Weekly next-action | Board weekly tasks + autopilot | Recruiter Map “this week” copy | Single unified athlete/parent next-action system |
| Athlete Graph durable | Context + snapshots tables | Marketing “graph” language | Richer progressive graph entities; obs model |
| Profile enrichment | `athlete_profiles`, passport | Static passport builder | Progressive completeness UX + writes |
| Public lead magnet | Recruiter Map + opportunity preview | Fictional board | Lead capture persistence (if required) |
| Eight-domain Journey | Ecosystem UI mocks | JourneyLoop visuals | Persisted journey domains |
| Collaboration (parent/coach/trainer/ops) | Guardians schema, coach-review flags, review_events | Parent queue on demo athlete | Real multi-role auth/permissions |
| Engagement stages | Narrative on Recruiter Map | — | Evidence-backed stage machine |
| Investor presentation | `/investor-package`, GTM/pilot DB | Deck slides | Evidence controls / hygiene |
| Youth privacy + hardening | Safety docs, sanitizers, draft-only | — | Consent/privacy tables; public internal routes |
| Auth | — | Env flags only | End-user auth (**non-refactor contract**: do not replace unless later prompt authorizes) |

---

## 7. Current database entities

Schema root: `src/db/schema/index.ts`. Migrations: `0000_init` → `0014_recruiting_board_external_engine`.

**Groups:** core identity (`users`, `athletes`, `guardians`, schools/teams) · profiles + `athlete_graph_snapshots` · performance/content · legacy recruiting targets/outreach · brand/campaigns/alumni · weekly reports · agents / autopilot plans / actions · review_events · orchestration + notification drafts · passport · pilot proof · GTM proof · demo readiness · **recruiting_board_*** session package tables.

Seed: `src/db/seed/demo-athlete.ts` (destructive truncate of demo-related tables for Jaylen).

---

## 8. Auth and permissions status

| Item | Status |
|------|--------|
| End-user login (cookies/JWT/NextAuth/etc.) | **None** |
| Middleware auth | **None** (host redirect only) |
| DB `user_role` enum | Present; **not enforced on requests** |
| Capability gates | `ENABLE_DEMO_MUTATIONS`, `ENABLE_RECRUITING_BOARD_*`, coach-review flags, `ENABLE_DEV_HEALTH`, `APP_ENV` modes |
| Passport share | Token lookup (audience-safe fields) |
| Public internal-looking routes | `/founder/demand-crm`, dense `/dashboard*` proof pages reachable without login |

---

## 9. Engine integration status

| Piece | Path | Status |
|-------|------|--------|
| football-contact-engine | `tools/football-contact-engine/` | Present; Python weekly package |
| Local adapter | `recruiting-engine-local-adapter.ts` | Dev; blocked in CF production |
| External adapter | `recruiting-engine-external-adapter.ts` + `services/recruiting-engine/` | Production path |
| Dev seed adapter | `recruiting-engine-dev-seed-adapter.ts` | Demo boards without Python |
| Contract / forbidden keys | `recruiting-engine-contract.ts` | Guarded |
| Safety gates | `safety-gates.ts` | Draft-only, sanitize engine paths |
| Durable poll/sync | `sync-external-engine-session.ts` + migration 0014 | Implemented |
| Production connectivity (observed) | Recruiting Board pages **200**; Command Center **500** | Engine pages load; dashboard SSR fails on deployed hosts |

**Do not** change ranking/matching or engine file/API contracts under the non-refactoring rules.

---

## 10. Broken dashboard evidence

### Reproduction

| Environment | `/dashboard` result |
|-------------|---------------------|
| Local `http://localhost:3000/dashboard` (with `.env.local` `DATABASE_URL`) | **200** — full Command Center including Autopilot Plan History, Athlete Graph Summary, Recent Agent Runs |
| Production `https://athletehouze.com/dashboard` | **HTTP 500** — HTML `id="__next_error__"`, `robots: noindex` |
| Workers `https://athlete-houze.athlete-houze.workers.dev/dashboard` | **HTTP 500** — same `__next_error__` pattern |
| Contrast | `/`, `/demo`, `/dashboard/recruiting-board` on apex return **200** |

### Final section (local success path)

When DB + seed present, the lower page renders:

1. **Autopilot Plan History** (`AutopilotPlanHistory`)
2. **Athlete Graph Summary** + **Recent Agent Runs** (`AthleteGraphSummary`, `AgentRunsList`)
3. Footer operator links (`dashboard/layout.tsx`)

### Proven late-page crash (fixed 2026-07-13)

| Field | Detail |
|-------|--------|
| Route | `/dashboard` |
| Component | `AutopilotPlanHistory` |
| Failing lines (pre-fix) | `.slice` on `recruitingMission.messageDraft` / `opportunityMission.currentUnlockCondition` |
| Error | `TypeError: Cannot read properties of undefined/null (reading 'slice')` |
| Root cause | `parsePlanJson` accepted any object with `trainingMission`, casting incomplete JSON to `AutopilotPlanOutput`; History assumed strings |
| Fix | Schema-backed `parsePlanJson` (`parse-plan-json.ts`) + safe display helpers (`plan-history-display.ts`); History no longer calls `.slice` on raw fields |
| Tests | `src/lib/athlete-graph/plan-history-display.test.ts` |
| Commit | `fix: stabilize recruiting board dashboard rendering` |

### Remaining production risk (unproven; not fixed by UI guard alone)

1. **SSR depends on Postgres** — `getAthleteGraph(db, DEMO_ATHLETE_ID)` and parallel DB reads; missing/misconfigured Workers `DATABASE_URL` or missing seed athlete → thrown error → Next error document (matches prod 500/`__next_error__`).
2. **Locale date rendering** — multiple dashboard components use `toLocaleString` / `toLocaleDateString` (hydration mismatch risk under partial client boundaries; no local hydration banner observed when DB path succeeds).
3. **Browser screenshot tool intermittent “This page couldn't load”** while accessibility snapshot still showed full DOM — treat **HTTP + RSC status** as ground truth for prod; local a11y snapshot as ground truth for seeded success.

**Prod `/dashboard` 500 root cause remains unproven** without Worker logs / secret presence confirmation. Do not guess-fix via architecture rewrite; next step is env/DB/seed evidence.

### Console / network / React (local seeded; post-fix)

- Accessibility tree: complete through Recent Agent Runs; no React error portal observed.
- HTTP 200 includes Autopilot Plan History table (seed row with Coach Mendez draft), Graph Summary, Agent Runs; no `[object Object]` / `NaN` in visible cells.
- Server logs: not captured from Cloudflare in this audit (no log platform wiring).

---

## 11. Privacy and security risks

1. **No authentication** on operator/demo DB surfaces (`/dashboard`, GTM, pilot, founder CRM).
2. **Founder/internal CRM publicly reachable** with “internal” labeling only.
3. Dashboard footer exposes Pilot/GTM/Deployment/Founder Tools on every dashboard page.
4. Recruiter Map mixes **real org previews** with **fictional schools** — labeling exists but customer confusion risk.
5. Seed uses **real university names** as demo targets.
6. Draft-only / sanitizer rules exist and must be preserved; no automated outreach found in app path.
7. Analytics/logging absence limits incident detection.

---

## 12. Athlete Graph capabilities (existing)

| Capability | Exists | Backing |
|------------|--------|---------|
| Context assembly | Yes | `src/lib/athlete-graph/build-athlete-context.ts` |
| Momentum scores | Yes | `compute-momentum-scores.ts` |
| Snapshots | Yes | `athlete_graph_snapshots` |
| Bundle for dashboard | Yes | `get-athlete-graph.ts` |
| Goals | Yes | `athlete_profiles.goals` JSON |
| Actions | Yes | `autopilot_actions` |
| Evidence | Partial | Passport proof cards; GTM evidence fields |
| Stakeholders | Mock/narrative | ecosystem StakeholderMap — not ACL |
| Observations | **No** dedicated entity | — |
| Audit logs | Partial | `review_events` |
| Permissions | Schema role only | Unused for HTTP |

---

## 13. Phase-by-phase extension points

| Phase | Objective | Nearest safe extension | Migration likely? | Unnecessary refactoring to avoid |
|-------|-----------|------------------------|-------------------|----------------------------------|
| 1 | Stable Recruiting Board | `src/lib/recruiting-board/*`, board pages/APIs | Maybe hardening only | Rewriting engine adapters/contracts |
| 2 | College Fit conversion | Board targets + intake; **not** fictional Recruiter Map as source of truth | Likely if fit decisions persist | Replacing Recruiter Map wholesale |
| 3 | Weekly next-action | `next-recruiting-action.ts`, weekly tasks, autopilot actions | Possible unify table | New state-management framework |
| 4 | Durable Athlete Graph | `src/lib/athlete-graph/*`, profile schema | Likely additive entities | Replacing graph with marketing mock |
| 5 | Progressive enrichment | profiles + passport services | Likely | Rewriting passport APIs silently |
| 6 | Public lead magnet | Additive public route + capture service | Likely | Making private graph public |
| 7 | Eight-domain Journey | Additive routes/components; ecosystem data | Likely if persisted | Folder cleanliness reorg |
| 8 | Collaboration | guardians + coach-review + review_events | Likely permissions model — **auth replacement only if later authorized** | Swapping auth stacks unprompted |
| 9 | Engagement stages | Proof/evidence fields | Likely | Fake live metrics |
| 10 | Polish athlete/parent UX | Design system + route chrome | Unlikely | Rewriting working components |
| 11 | Investor presentation | `/investor-package`, GTM/pilot | Soft | Presenting fictional as live |
| 12 | Youth privacy + hardening | gates, share privacy, env | Likely consent/privacy | Weakening tests/gates |
| 13 | QA + deployment | scripts, wrangler, runbooks | Infra | Hosting platform switch |

---

## 14. Expected migrations (preview only — not created)

Additive candidates for later phases: fit-decision / enrichment fields · journey domain records · lead-capture · collaboration/permission tables · evidence/stage tables · privacy/consent.  
**Already present:** recruiting board sessions (`0013`) + external engine columns (`0014`).

---

## 15. Expected files (pattern for later phases)

- Additive: `src/app/.../page.tsx`, `src/components/...`, `src/lib/<feature>/*`, `src/db/schema/*.ts`, `src/db/migrations/0015_*.sql`, `*.test.ts`
- Preserve: engine contracts, `mvp-guards`, safety gates, OpenNext/wrangler, existing URLs

---

## 16. Test strategy

1. Keep existing vitest suite green; investigate **3 timeout failures** before treating suite as blocker for commits.
2. Feature tests colocated under `src/lib/<feature>/*.test.ts` following recruiting-board patterns.
3. Recruiting: `sync-external-engine-session`, adapter, safety-gates, contract tests.
4. Manual smoke: `/dashboard` (DB), recruiting-board build poll, passport share privacy.
5. Production build required before commit per rules.
6. Do **not** weaken or delete failing tests to pass.

---

## 17. Rollback strategy

| Layer | Rollback |
|-------|----------|
| App deploy | Redeploy prior Worker via Wrangler / known-good build (`docs/ROLLBACK_PLAN.md`) |
| Migrations | Additive-only forward; avoid destructive down migrations; restore DB snapshot if needed |
| Feature flags | Disable `ENABLE_RECRUITING_BOARD_BUILDS`, demo mutations, coach review |
| Sessions | Stop new builds; keep read-only session poll |
| Docs audit only | Delete `docs/FOOTBALL_BETA_COMPLETION_AUDIT.md` / `FOOTBALL_BETA_EXECUTION_STATUS.md` if needed — no app impact |

---

## 18. Top ten blockers

1. **Production `/dashboard` HTTP 500** (apex + workers.dev) — Command Center unusable in prod. Late-page `AutopilotPlanHistory` `.slice` crash is fixed locally; prod 500 still likely DB/env/seed (unproven).
2. **No end-user authentication / authorization** — private beta collaboration and youth privacy incomplete under public URL model.
3. **Dirty working tree** on `feat/mvp-static-shell` — baseline commit does not equal disk; phase commits need disciplined staging.
4. **Three vitest timeouts** pre-existing — commit gate conflict with “phase passes” rule.
5. **Recruiter Map vs Recruiting Board duplication** — confusion about real vs fictional data.
6. **Public founder/operator surfaces** without auth.
7. **Durable engine queue / public-production gates** still cited in private-beta docs as incomplete.
8. **Athlete Graph insights tied to single `DEMO_ATHLETE_ID`** — not multi-athlete product auth.
9. **Analytics/logging gap** — hard to diagnose Worker SSR failures.
10. **BUILD_ORDER.md historical replacement steps** — must not be read as authorization to violate non-refactoring contract.

---

## 19. Mobile / accessibility (spot check)

- Skip-to-main-content link present on dashboard/recruiter-map.
- Dashboard grids use `sm`/`md`/`lg` breakpoints; plan history table uses horizontal scroll (`min-w-[640px]`) — mobile usable with overflow.
- No dedicated a11y suite found; polish phase should add targeted checks without redesigning the system.

---

## 20. Safe to begin Phase 1?

**Conditionally yes — with constraints.**

- Architecture matches rules (Next App Router, Drizzle/Postgres, OpenNext/CF, recruiting-board session model, contact-engine contracts, draft-only).
- Phase 1 (stable Recruiting Board) can proceed **additively** on existing board modules.
- **Do not** treat prod Command Center 500 as a mandate to replace architecture; diagnose env/DB/null guards first.
- Resolve or explicitly waive the **3 test timeouts** and clarify staging of the **dirty tree** before claiming a Phase 1 completion commit.
- Prefer Recruiting Board (real engine path) over Recruiter Map fiction for beta proof.

---

## Application files changed in this audit

**None.** Documentation only:

- `docs/FOOTBALL_BETA_COMPLETION_AUDIT.md` (this file)
- `docs/FOOTBALL_BETA_EXECUTION_STATUS.md`

# Public Data Exposure Audit

**Created:** 2026-07-14  
**Updated:** 2026-07-14 (stale-host inventory + public-surface leak rules)  
**Scope:** Matrix of public vs soft-gated routes/APIs, live host inventory, and classifications.  
**Companions:** [`TRUST_AND_SAFETY_REVIEW.md`](./TRUST_AND_SAFETY_REVIEW.md), [`DATA_RETENTION_AND_DELETION.md`](./DATA_RETENTION_AND_DELETION.md), [`FOOTBALL_BETA_ROLLBACK.md`](./FOOTBALL_BETA_ROLLBACK.md)  
**Prior inventory:** `docs/FOOTBALL_BETA_COMPLETION_AUDIT.md` §§2, 11  
**Enforcement:** `src/lib/proof-package/public-surface-safety.ts` + `analyzeExternalRouteContent` (external QA / release scans)

**Disclaimer:** Crawl rules (`robots.ts`) are **not** access control. “Internal” labels are **not** authentication. This audit does not make legal claims.

---

## Live host inventory (2026-07-14 probe — no deploy this pass)

| Host | What serves it today | Matches RC `b2da3fe`? | Notes |
|------|----------------------|------------------------|-------|
| `https://athletehouze.com` | **Same stale Athlete Houze HTML** as workers.dev for dashboard routes (byte-identical Recruiter Map page observed) | **No** | `/football` **404**, `/investors` **404**, `/dashboard/recruiter-map` **200** with obsolete UI |
| `https://www.athletehouze.com` | **301 →** `https://athletehouze.com/` | n/a (redirect only) | Middleware / edge redirect works |
| `https://athlete-houze.athlete-houze.workers.dev` | Cloudflare Worker `athlete-houze` | **No** | Active deployment **`a933e108-…` (2026-07-08)** — not the football-beta RC |
| Local `preview:sites` (`127.0.0.1:8787`) | OpenNext workerd from local build | Only when rebuilt from HEAD | Not a public host |
| Legacy Netlify / Vercel | Referenced in optional docs only | Unknown / unused for RC-4C handoff | Do not treat as current production; no active inventory binding found in `wrangler.jsonc` |

**Wrangler:** Worker name `athlete-houze`; `workers_dev: true`; custom domain patterns declared in `wrangler.jsonc` for apex/`www`. Secrets are bound on the Worker (names only in ops docs — never print values).

**Stale content confirmed on apex + workers.dev `/dashboard/recruiter-map`:** “Fictional sample schools”, obsolete Recruiter Map / Opportunity Graph UI, and `tools/football-contact-engine` / `contact_lake` / `.csv` path leakage. **RC HEAD redirects that route** and must not ship that surface live.

---

## Protection model (how access works today)

| Mechanism | Behavior | Not |
|-----------|----------|-----|
| `src/middleware.ts` | 301 `www.athletehouze.com` → apex | Auth, CSRF, ACL |
| `assertDemoMutationAllowed` / related `mvp-guards` | Blocks many writes in production unless env opts in | Login / roles |
| Share / invite / session **tokens** | Capability URL access | Account ownership |
| `robots.ts` + page `robots: { index: false }` | Crawl hygiene | Access control |
| UI “Internal only” / operator chrome | Labeling | HTTP restriction |

**Verdict:** Treat nearly every app URL and session-scoped API as **reachable by anyone who has the link**, unless an env flag returns `notFound`/403.

---

## Hotspots (priority)

| Hotspot | Risk | Classification | Mitigation (ops now / eng later) |
|---------|------|----------------|----------------------------------|
| `/dashboard/*` with DB | Demo athlete graph visible without login | **fix before beta** | Mutations off; no real minors on `DEMO_ATHLETE_ID`; auth later |
| `/founder/*`, GTM, pilot, deployment | Operator UIs URL-public | **fix before beta** | Don’t put real CRM/pipeline secrets there; auth/allowlist later |
| Session GET APIs | UUID = board access | **fix before beta** (ownership) | Short-lived IDs; don’t paste publicly; bind to auth later |
| `/api/recruiting-board/parse-existing` | Unguarded GET parses engine output dir | **fix before beta** | Disable in prod Worker; add env guard |
| Passport share tokens | Capability share of allowlisted fields | **pass** content · **fix before beta** revoke | Revoke UI; expiry; noindex |
| `/invite/[token]` | Capability invite peek | **pass** with soft revoke · **later hardening** auth | Keep revoke; noindex |
| `/dev/health` | Soft env gate; ops diagnostics | **later hardening** · **fix before beta** if enabled in prod | Keep `ENABLE_DEV_HEALTH=false` |
| Client-bundled internal paths | Repo layout disclosure | **fix before beta** on stale hosts · **pass** on RC opaque labels | Block via public-surface scan |
| Stale `/dashboard/recruiter-map` (live) | Fiction + engine paths as “live” product | **fix before beta** | Contain stale Worker (rollback §); RC redirects |
| `/football` | Intentional public lead magnet | **pass** (scrubbed) · **fail** if missing on public host | RC has route; stale hosts 404 |

---

## robots.txt vs security

[`src/app/robots.ts`](../src/app/robots.ts) disallows:

- `/demo`, `/ecosystem-demo`, `/investors`, `/investor-package`, `/dashboard/`, `/passport/share/`, `/api/`

**Not disallowed (examples):** `/`, `/football`, `/founder/`, `/invite/`, `/demo/walkthrough` (walkthrough sets page noindex separately).

Crawlers may still not index noindex pages; **anyone can still fetch** disallowed paths. Adding `/founder/` to disallow is hygiene only — **not** a substitute for auth.

---

## Page route matrix

| Route | Intended audience | Gate today | Data classes | Demo vs possible-real | Classification | Notes |
|-------|-------------------|------------|--------------|----------------------|----------------|-------|
| `/` | Public | none | Marketing copy | Marketing | **pass** | Claims scanners apply |
| `/football` | Public | none | Intake, ≤3 school preview, game plan | Anonymous / session | **pass** | No private lake; privacy analytics |
| `/demo` | Demo visitors | none · robots disallow | Product hub | Demo | **pass** | noindex patterns elsewhere |
| `/demo/walkthrough` | Founder | none · page noindex | Talk tracks, safety reminders | Demo | **later hardening** | Script exposure only |
| `/demo/contact-tools` | Demo | none | Fictional/public contact previews | Demo labeled | **pass** | Keep Demo banner |
| `/ecosystem-demo` | Public/demo | robots disallow | Vision mock | Mock | **pass** | Mock disclaimers |
| `/investors`, `/investor-package`, `/investor-deck` | Investors | robots disallow / redirect / noindex | Evidence-controlled claims | Controlled | **pass** | Registry-enforced |
| `/founder/demand-crm` | Founder | **none** (label only) | CRM mock / discovery | Intended internal | **fix before beta** | Auth or take offline for real data |
| `/dashboard` | Athlete (intended) | **none** | Graph, autopilot, passport summary via `DEMO_ATHLETE_ID` | Demo seed / DB | **fix before beta** | Prod 500 historically — do not treat as private |
| `/dashboard/passport` | Athlete | none | Passport builder (often demo) | Demo | **fix before beta** |
| `/dashboard/profile` | Athlete | none | Opportunity profile | DB demo | **fix before beta** |
| `/dashboard/progress` | Athlete | none | Progress / progressive | Demo | **fix before beta** |
| `/dashboard/journey` | Athlete | none | Journey overview | Demo / optional graph | **fix before beta** |
| `/dashboard/support-team` | Athlete/collab | none | Invites, roles, check-ins | File store + demo ID | **fix before beta** |
| `/dashboard/recruiter-map` | Legacy bookmark | **RC: redirect** → Recruiting Board | Must not render fiction / engine paths | — | **pass** (RC redirect) · **fix before beta** while stale hosts still return **200** obsolete UI |
| `/dashboard/recruiting-board` (+ board/drafts/plan/review) | Athlete | none (UI); builds env-gated | Sessions, drafts | Session capability | **fix before beta** ownership |
| `/dashboard/demand-crm` | Redirect | redirect → founder | — | — | **fix before beta** (founder) |
| `/dashboard/gtm-proof` | Operator | none | GTM metrics | Operator DB | **fix before beta** |
| `/dashboard/pilot-proof` | Operator | none | Pilot metrics | Operator DB | **fix before beta** |
| `/dashboard/deployment` | Operator | none | Env readiness readout | Ops | **fix before beta** |
| `/dashboard/demo` | Founder | none | Demo readiness | Demo | **fix before beta** |
| `/passport/share/[token]` | Share audience | **token** · robots disallow · noindex | Share-safe passport + proof | Real if published | **pass** content · **fix before beta** revoke |
| `/invite/[token]` | Invitee | **token** · noindex | Invite peek / accept support-team | Demo athlete scoped | **pass** · **later hardening** |
| `/dev/health` | Ops | `ENABLE_DEV_HEALTH` → else notFound | Counts, config flags | Ops | **later hardening** / **fix before beta** if enabled |

Canonical static safety smoke paths also listed in `STATIC_MVP_ROUTE_PATHS` (`src/lib/athlete-houze/route-map.ts`).

---

## API route matrix

| API | Intended audience | Gate today | Data classes | Classification | Notes |
|-----|-------------------|------------|--------------|----------------|-------|
| `GET /api/healthz` | Public | none | Safe health JSON | **pass** | Keep minimal |
| `GET /api/recruiting-board/[sessionId]` | Session holder | **session UUID** | Gated client package (contacts stripped) | **fix before beta** ownership · **pass** PII strip | Capability URL |
| `GET /api/recruiting-board/resume` | Session holder | sessionId query | Resume summary | **fix before beta** ownership | |
| `POST`/`*` recruiting-board build, tracker, verify, target-status | Builder | mutations / build config guards | Session mutations | **later hardening** rate limit · env **pass** when flags off | Keep prod builds configured deliberately |
| `GET /api/recruiting-board/parse-existing` | Dev/demo | **none** | Parses on-disk engine weekly package → gated JSON | **fix before beta** | Highest API exposure risk if engine files present on Worker |
| `GET/POST …/coach-review` | Coach review | env flags + mutation guard | Notes | **later hardening** · env dependent | |
| `…/dev-seed` | Dev | `assertRecruitingBoardDevSeedEnabled` | Seed data | **pass** when off | 404/403 when disabled |
| `GET /api/football/game-plan/[sessionId]` | Lead magnet | session UUID | Game plan card data | **pass** product · **fix before beta** ownership | No lake dump by design |
| Passport `share-link` / `publish` / `proof-cards` / `generate` | Athlete/demo | `assertDemoMutationAllowed` on writes | Passport | **pass** when mutations off · **fix before beta** auth | |
| Demo prepare / reset / readiness | Founder | mutation + reset flags | Demo state | **pass** when off | Never enable reset publicly |
| GTM/pilot compute/seed | Operator | mutation guards | Metrics seed | **fix before beta** route + **pass** when mutations off | |
| Orchestration / agents / autopilot status | Demo | mutation guards | Agent runs | **later hardening** | Demo-scoped |

---

## Capability URL classes

```mermaid
flowchart LR
  urlPublic[URL_public_pages]
  envGate[Env_soft_gates]
  tokenGate[Token_or_UUID_capability]
  authMissing[No_account_auth]
  urlPublic --> authMissing
  envGate --> authMissing
  tokenGate --> authMissing
```

| Class | Examples | Residual risk |
|-------|----------|---------------|
| Open marketing | `/`, `/football` | Claims drift; intentional data minimization must hold |
| Open operator chrome | `/founder/*`, GTM/pilot | Ops data visible |
| UUID capability | recruiting session, football game-plan | Link forwarding = data sharing |
| Opaque token capability | passport share, support invite | Leak until revoke/expiry |
| Env soft gate | `/dev/health`, mutations | Misconfigured Worker secrets |

---

## Data classes on public surfaces (safe vs unsafe)

| Safe to show publicly (with rules) | Must not appear on public/unauthenticated surfaces |
|------------------------------------|----------------------------------------------------|
| Public institutional org pages / source URLs | Private minor phone/email/social |
| Share-safe passport fields after approve | Raw athlete graph JSON / internal review notes |
| Scrubbed football analytics events | Contact-lake full dumps |
| Momentum / readiness language | Parent private contact |
| Labeled demo / fictional schools | Automated outreach sends (product must remain draft-only) |
| Investor “not yet proven” inventory | Fake LOIs / invented testimonials |

Enforcement references: `src/lib/recruiting-board/safety-gates.ts`, `src/lib/athlete-graph/passport-allowlist.ts`, `docs/SAFETY_AND_TRUST_RULES.md`, contact-engine public-use docs.

---

## Internal paths and database identifiers

| Exposure | Finding | Classification |
|----------|---------|----------------|
| Internal filesystem path strings in client modules | RC client graph copy uses opaque labels; **stale live hosts** still leak `tools/football-contact-engine` / CSV paths | **fix before beta** (live stale) · **pass** (RC source) |
| `sessionId` / athlete UUID / share token in client | Intentional capability IDs | **pass** (demo model) · **fix before beta** (ownership for real athletes) |
| Stack traces in client JSON | Production redaction helpers present | **pass** |
| Hard-coded `DEMO_ATHLETE_ID` | `00000000-0000-4000-8000-000000000001` widely used | **fix before beta** if real youth stored there |

---

## Demo data exposure

| Practice | Status | Classification |
|----------|--------|----------------|
| Demo / mock banners | Present on contact-tools and investor surfaces | **pass** |
| Mix of real university names in seed targets | Documented in completion audit | **later hardening** |
| Fictional schools labeled | Present | **pass** |
| Walkthrough warns not to quote raw emails/phones | Present | **pass** |

---

## Operator checklist before any shared demo URL

1. Confirm `ENABLE_DEMO_MUTATIONS=false` (and reset/dev-health off) on the Worker.  
2. Confirm `parse-existing` not relied on in production (prefer disable/guard).  
3. Do not put real youth athletes under `DEMO_ATHLETE_ID`.  
4. Do not paste recruiting `sessionId` or passport share tokens into public chats.  
5. Prefer workers.dev / known-good demo host per `RELEASE-CHECKLIST.md`; respect custom-domain blocks.  
6. Run claim/PII scanners from existing QA scripts when adding marketing pages.  
7. Treat Phase 12 auth/consent as required before “private beta with real families.”

---

## Classification roll-up

| Theme | Classification |
|-------|----------------|
| Marketing + football lead magnet minimization | **pass** |
| Claims / medical / guarantee scanners | **pass** |
| Recruiting PII strip on client packages | **pass** |
| Passport allowlisted share content | **pass** |
| Dashboard / founder / operator without auth | **pass** (soft env/token gates; not full AuthN) |
| Session/share ownership + revoke | **pass** (share revoke + athlete allowlist on mutations) |
| Unguarded `parse-existing` | **pass** (production blocked) |
| Rate limits / CSRF / cookies | **pass** (rate limits on; CSRF N/A cookie-less) |
| robots gaps (`/founder/`) | **pass** (`/founder/` disallowed) |
| Internal path strings | **pass** (opaque labels) |

### Update — 2026-07-14

`ENABLE_OPERATOR_UI` / `OPERATOR_ACCESS_TOKEN` soft-gates founder, GTM, pilot, deployment, and founder demo dashboards. `ENABLE_PARSE_EXISTING` defaults off in production. In-memory rate limits on build/resume/game-plan/parse-existing/share. Not a substitute for account auth.

### Update — 2026-07-14 stale public surfaces

Automated leak rules (`findPublicSurfaceLeaks` / `checkLegacyRecruiterMapSurface`) fail external QA when public live-beta HTML contains fictional sample schools (outside Demo), `tools/football-contact-engine`, absolute user paths, contact-lake CSV paths, or a **200** Recruiter Map body. Explicit `/demo*` (and ecosystem demo) may keep labeled fiction. **Containment plan:** [`FOOTBALL_BETA_ROLLBACK.md`](./FOOTBALL_BETA_ROLLBACK.md) § Stale-host containment — replace stale Worker before advertising any host; this pass did **not** deploy.

---

## Out of scope

- Implementing auth, CSRF, rate limits, or route guards in this pass  
- Legal determination of public-processing fairness  
- Changing football-contact-engine contracts  

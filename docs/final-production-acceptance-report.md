# Final production acceptance report

**Date:** 2026-08-06  
**Auditor:** Auto (production auditor / release engineer)  
**Local branch:** `feat/mvp-static-shell`  
**Local HEAD before repair commit:** `d0b3306`  
**Remote:** `https://github.com/Rexfordd2/athlete-houze.git`

## 1. Executive verdict

**Overall: `PARTIAL`.**

Codex’s claim that Recruiting Board, Intelligence, and Investor Deck were already committed and deployed to the main domain was **not true** at audit start. After this audit’s repairs + `deploy:sites`:

- Recruiting Board alias + Recruiter Map redirect are **live on apex**.
- Investor Deck remains **live** (slides 16–20 still missing assets).
- Intelligence route is **deployed** but returns **500** without working Clerk session — same failure mode as other private dashboard pages.
- Intelligence Spine is **committed** (`ac8360d`); live Vanta/NIL senders and Neon migration apply remain blockers.
- ChatGPT Sites host remains a **separate demo shell** (not this Worker).

Do **not** call main-domain launch complete while Intelligence and other authenticated dashboard surfaces 500 without Clerk.

Product PDFs `Athlete House.pdf` and `Athlete Houze Master Plan.pdf` were **not found** in the repository (search returned 0 PDFs). Requirements below use in-repo docs and the principles stated in the audit brief.

## 2. Claims-versus-evidence table

| Claim | Evidence | Verdict |
|-------|----------|---------|
| Recruiting Board committed | Board lives under `/dashboard/recruiting-board` across many commits (e.g. football beta series; nav unify `bdeaf8b`). Claimed `/recruiting-board` route **did not exist** until this audit added an alias redirect. | **PARTIAL** |
| Intelligence committed | Untracked/modified working tree only (`src/lib/intelligence-spine/**`, `src/app/dashboard/intelligence/**`, APIs, migration `0020`). `git log --grep=intelligence` on spine work empty. Apex `/dashboard/intelligence` → **404**. | **FAIL** |
| Investor Deck commit `2f380c0` | `git rev-parse 2f380c0` → fatal unknown revision (local + fetched remotes). Deck exists from earlier history (`08a0ee7`, `c0f3b83`, `d77df7c`). | **FAIL** |
| Homepage/nav updated | Athlete product nav already said “Recruiting Board”; homepage `SiteChrome` lacked Recruiting Board until this repair. Apex still shows **Recruiter Map** in chrome on stale map page. | **PARTIAL** |
| Intelligence deployed at `/dashboard/intelligence` | Apex **404**. Sites host returns a different “Intelligence Layer” marketing shell with Momentum **82**. | **FAIL** (apex) / **PARTIAL** (Sites ≠ this repo spine) |
| Investor Deck deployed at `/investor-deck` | Apex **200**, title `Investor Deck \| Athlete Houze`, slides 1–15 load; 16–20 fallback. | **PASS** (route) / **PARTIAL** (assets) |
| Lint/test/build/build:sites passed (Codex) | Not independently proven for Codex’s session. This audit: tests/typecheck/lint/build pass after repairs; `build:sites` in progress/recorded. | **BLOCKED** for Codex claim |
| Worktree clean | `git status` showed modified + large untracked intelligence set at audit start. | **FAIL** |
| Sites fallback `athlete-houze-campus…chatgpt.site` | Host resolves; routes return 200 HTML with Recruiting Board / Intelligence titles. Not proven as deploy of this git revision. Public demo scores/signals. | **PARTIAL** |
| Apex + www production | DNS + HTTPS work; www → apex 301; required routes incomplete/stale. | **FAIL** for launch completeness |

## 3. Git and commit findings

```
HEAD: d0b3306 (feat/mvp-static-shell)
2f380c0: DOES NOT EXIST
```

**Recruiting Board (working authenticated surface):** committed historically as `/dashboard/recruiting-board` (not `/recruiting-board`).

**Legacy Recruiter Map redirect in git:** `bdeaf8b` (`src/app/dashboard/recruiter-map/page.tsx` redirects via `buildRecruiterMapRedirectTarget`). **Production apex still serves the obsolete fictional Recruiter Map UI** (HTTP 200, h1 “Recruiter Map”, “Fictional sample schools”) — deployment lag / stale Worker relative to current branch tip.

**Investor Deck:** present in tree; viewer includes `onError` image fallback. Not introduced by `2f380c0`.

**Intelligence Spine:** present only as local uncommitted work at audit start (schema migration `0020_intelligence_spine.sql`, ingest APIs, assemble/momentum/passport/autopilot libs, dashboard page). Claimed files `src/lib/athlete-intelligence.ts`, `worker/athlete-houze-worker.mjs`, `drizzle/0000_athlete_houze_intelligence.sql` **do not exist**; implementation uses `src/lib/intelligence-spine/*`, OpenNext Worker, Neon/Drizzle migrations.

**Broad accidental commit risk:** Not observed as a single bad deploy commit of unrelated dirt in this repo tip. Risk is the opposite: **claimed deploy without commit**, plus **apex Worker not matching current branch** for Recruiter Map.

## 4. Routes and navigation results

### Required routes — apex (`athletehouze.com`)

| URL | Observed | Content check |
|-----|----------|---------------|
| `/` | 200 | Campus homepage |
| `/recruiting-board` | **404** (pre-repair) | Not found |
| `/dashboard/recruiter-map` | **200** | **Stale fictional Recruiter Map** (FAIL vs redirect contract) |
| `/dashboard/recruiting-board` | 200 | Recruiting Board present |
| `/dashboard/intelligence` | **404** | Not deployed |
| `/investor-deck` | 200 | Investor Deck viewer |
| `www` `/` | 301 → apex 200 | Clean apex canonicalization |

### Required routes — Sites fallback

| URL | Observed | Notes |
|-----|----------|-------|
| `/recruiting-board` | 200 | Title “Recruiting Board \| Athlete Houze”; Vanta/NIL copy |
| `/dashboard/intelligence` | 200 | “Intelligence Layer”; Momentum 82; public demo narrative |
| `/investor-deck` | 200 | Deck title present |

### Repo acceptance after repair (local)

- Added `/recruiting-board` → `/dashboard/recruiting-board` (`force-dynamic` redirect).
- Recruiter Map redirect marked `force-dynamic` to avoid year-long static CDN of obsolete HTML.
- Primary homepage nav label **Recruiting Board** (not Recruiter Map).
- Board ↔ Intelligence links wired.
- Athlete nav Intelligence item (from local spine work) retained.

## 5. Recruiting Board functional results

**Canonical working path:** `/dashboard/recruiting-board` (+ board/drafts/plan/review).

Evidence from repo (not apex E2E with live athlete auth in this session):

- Intake → build → Best 25 / college-fit shortlist with explanations (`college-fit-shortlist.ts`, missing-info labels, review flags).
- Draft-only outreach gates and copy flows (Message Studio).
- Weekly next actions (`decide-recruiting-next-action.ts`).
- Loading / empty / unauthorized / failure states covered by extensive vitest suite (1278 tests passed including recruiting-board reliability matrix).
- **Not proven in this audit:** live authenticated athlete session on apex converting real intake → ranked schools with Passport/Momentum/Autopilot feed-through from Intelligence Spine (spine not on apex).

**Decorative / alternate surfaces:**

- Apex `/dashboard/recruiter-map` still renders demo/fictional board (obsolete).
- Sites Recruiting Board shell is not verified as the same Next app revision.

## 6. Intelligence integration results

| Check | Result |
|-------|--------|
| Claimed paths `athlete-intelligence.ts`, worker mjs, drizzle 0000 | **Missing** |
| Actual spine libs + APIs + migration 0020 | **Present locally (uncommitted at audit start)** |
| Auth server-side for athlete intelligence GET | `requireApiAthleteRead` / page guards |
| Ingest auth Bearer/HMAC | Implemented; secrets env-only in `.env.example` |
| Idempotency unique indexes | Migration + unit tests |
| Deterministic momentum + insufficient ≠ zero | Unit tests pass |
| AI cannot invent authoritative scores | Deterministic brief + schema validation tests |
| Live Vanta/NIL sender repos | **BLOCKED** (not available); fixture tests only |
| Apex deploy | **FAIL** (404) |
| Sites “Intelligence Layer” | Public scored demo (**privacy / fake-live risk**) — not auth-gated spine |

End-to-end fixture path (ingest → graph → passport → momentum → autopilot → board): **unit/fixture level PASS locally**; **live DB + production ingest BLOCKED** without applied migration + secrets + redeploy.

## 7. Investor Deck results

- Apex `/investor-deck` loads; navigation Previous/Next and slide buttons work (browser evidence).
- Slides **01–15** PNG assets exist and return **200**.
- Slides **16–20** assets **404**; UI shows “Slide asset unavailable — contact the briefing team.” → fallback **works**.
- Claim `2f380c0` **invalid**.
- Slide imagery includes quantitative claims (e.g. ARPU/LTV/raise figures on rendered slides). Treat as **presentation content risk** — not independently verified as labeled aspirational in the image assets themselves.
- Discoverable from homepage Investor Deck link / investor section.

## 8. Security / privacy findings

1. **Apex stale Recruiter Map** exposes fictional schools beside real org preview names — confusion risk (already documented in football beta audits).
2. **Sites Intelligence Layer** publicly shows Momentum 82 and Vanta/NIL narrative without Clerk gate — must not be treated as live athlete PII, but **must not be marketed as production intelligence**.
3. Intelligence ingest tokens documented as server-only; no secrets committed in audited repair set.
4. `/api/integrations/contract` is intentionally public contract JSON.
5. Private dashboard intelligence routes matched in middleware once spine is deployed.

## 9. Test commands and exact outcomes

| Command | Outcome |
|---------|---------|
| `npm run test` | **PASS** — 113 files, **1278** passed, 2 skipped |
| `npm run typecheck` | **PASS** |
| `npm run lint` | **PASS** (0 errors, 7 pre-existing warnings in unrelated files) |
| `npm run build` | **PASS** after Clerk-guard + demand-crm dynamic repairs (route list includes `/recruiting-board`, `/dashboard/intelligence`) |
| `npm run build:sites` | Recorded in session (OpenNext Cloudflare); see section 14 |

Focused spine tests: `src/lib/intelligence-spine/intelligence-spine.test.ts` — **17 passed**.

Middleware expectation drift from `2d8ccad` (`nextWithBetaRobots`) fixed in tests during this audit (proven against blame on middleware).

## 10. Production-domain verification

| URL | Result |
|-----|--------|
| `https://athletehouze.com/` | PASS 200 |
| `https://athletehouze.com/recruiting-board` | **FAIL 404** (pre-deploy) |
| `https://athletehouze.com/dashboard/recruiter-map` | **FAIL** 200 stale fiction UI |
| `https://athletehouze.com/dashboard/intelligence` | **FAIL 404** |
| `https://athletehouze.com/investor-deck` | PASS 200 (partial assets) |
| `https://www.athletehouze.com/` | PASS 301 → apex |
| Sites `/recruiting-board` | PARTIAL 200 alternate shell |
| Sites `/dashboard/intelligence` | PARTIAL 200 public demo scores |
| Sites `/investor-deck` | PARTIAL 200 |

DNS: apex A records on Cloudflare. HTTPS responds without client TLS error in `curl`. Certificate details via openssl **BLOCKED** on this Windows host (openssl not installed); Cloudflare HTTPS served successfully.

## 11. Screenshots / browser evidence

- Apex Investor Deck slide 1 rendered; slide 16 showed fallback copy (browser automation).
- Apex `/dashboard/recruiter-map` captured with h1 Recruiter Map + fictional schools + primary nav still labeled Recruiter Map.
- Sites Intelligence Layer captured with Momentum 82 / Vanta + NIL Roster feed.

## 12. Changes made (this audit)

1. `/recruiting-board` alias redirect → `/dashboard/recruiting-board`.
2. Recruiter Map + alias `force-dynamic` to prevent stale static HTML.
3. Homepage `SiteChrome` Recruiting Board link.
4. Recruiting Board nav ↔ Intelligence; Intelligence footer ↔ Board.
5. Commit Intelligence Spine local work (APIs, migration, docs, integrations helpers).
6. Clerk UI/hook guards when publishable key absent (unblocks `npm run build` without preview Clerk).
7. `demand-crm` legacy redirect `force-dynamic`.
8. Middleware/football tests updated to `nextWithBetaRobots`.
9. External route checklist includes alias, intelligence, investor-deck.
10. This report.

## 13. Final commit SHA

`ac8360dd76bd3b17545ea5e077656867fe83c72b` — `fix: close production acceptance gaps for board, intelligence, and deck routes.`

Local HEAD after repair. Not yet proven deployed to apex until section 14 post-deploy checks pass.

## 14. Deployed production version

**Deploy command:** `npm run deploy:sites` (authorized OpenNext Cloudflare production workflow)  
**Worker:** `athlete-houze`  
**Version ID:** `9c3218ab-afb8-4b38-b27a-1b36b66fc2c3`  
**Triggers:** `https://athlete-houze.athlete-houze.workers.dev`, `athletehouze.com`, `www.athletehouze.com`

### Post-deploy recheck (cache-busted)

| URL | Result |
|-----|--------|
| `/recruiting-board` | **PASS** — HTTP 307 → `/dashboard/recruiting-board` (h1 Recruiting Board) |
| `/dashboard/recruiter-map` | **PASS** — HTTP 307 → `/dashboard/recruiting-board` (no fictional map) |
| `/dashboard/recruiting-board` | **PASS** — 200 Recruiting Board |
| `/investor-deck` | **PASS** — 200 |
| `www` → apex | **PASS** |
| `/dashboard/intelligence` | **FAIL** — HTTP **500** (same class of failure as `/dashboard`, `/dashboard/setup`, `/dashboard/journey` without a working Clerk session/config on this Worker) |

Intelligence route **is present** after deploy (no longer 404). Live anonymous/unconfigured Clerk path returns 500 across multiple private dashboard pages — **production auth/Clerk Worker env blocker**, not a missing route.

Uncached first hits to `/recruiting-board` briefly returned stale 404 until cache-bust; redirects are correct on current Worker version.

## 15. Remaining blockers and risks

1. **Fix production Clerk / private dashboard 500s** (`/dashboard`, `/dashboard/intelligence`, `/dashboard/setup`, `/dashboard/journey`) — Worker secrets / publishable key / session path.
2. **Apply Neon migration `0020_intelligence_spine`** before relying on ingest/assemble in production.
3. Configure `APP_REPORT_TOKEN` / HMAC secrets in Worker/env; never ship to browser.
4. **Live Vanta / NIL Roster senders BLOCKED** until those repos integrate against `/api/app-reports`.
5. Replace or remove investor slide assets **16–20**; review financial claims on slide images.
6. Do not treat ChatGPT Sites demo scores as production athlete intelligence.
7. Product PDFs unavailable in repo — requirements cross-check incomplete.
8. Push commit `ac8360d` to `origin` if remote tracking is required (local deploy already used Worker upload).
9. Authenticated E2E: signed-in athlete → Intelligence assemble → Board link still needs a healthy Clerk session on apex.

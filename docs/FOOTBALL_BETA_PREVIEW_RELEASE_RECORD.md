# Football Beta — Remote Preview Release Record

**Classification:** Isolated Cloudflare preview only — **not** production.  
**Created:** 2026-07-15  
**Updated:** 2026-07-18 (Owned board first-paint API stabilization)
**This document never contains secrets, connection strings, or private athlete information.**

### Owned board first-paint API stabilization (this phase)

| Field | Value |
|-------|--------|
| Branch | `feat/mvp-static-shell` |
| Starting Git SHA | `431595884d9a9eebd82c068a538489641dbe10f3` |
| Failure | Owned-board cold new-tab document returned 200 / zero Error 1102, but first-paint API intermittently returned HTTP 5xx; malformed session selectors always returned 500 (`Could not load your board.`) via Postgres uuid cast |
| Exact API | `GET /api/recruiting-board/[sessionId]` (board surface; no query required) |
| Root cause | Malformed session path segments reached Neon `uuid` queries and mapped through `recruitingBoardStoreErrorResponse` as HTTP 500; building-session engine sync throws could also escalate an otherwise-authorized paint to 5xx |
| Correction | Format-validate session selectors before Neon (`invalid_session` → 400); map invalid-uuid DB errors to 400; best-effort wrap external sync so paint returns the already-loaded summary; per-target mapping degrade; JSON-safe client response; auth error name fallback for 401 |
| Local verification | typecheck 0; lint 0; focused first-paint/board CPU/ownership suites pass; full suite 1049 pass / 2 skip; recruiting-engine 6 pass / 1 skip; build 0; `build:sites:preview` 0 |
| Production Worker / DNS / DB | Untouched |
| Migration applied | No |

### Authenticated football legal-status CPU stabilization (prior phase)

| Field | Value |
|-------|--------|
| Branch | `feat/mvp-static-shell` |
| Starting Git SHA | `a461a99c7aefc41f66ff1a2db25f0bb0bed054b1` |
| Runtime fix Git SHA | `cba67b60982096c35317eadca93bf2afbb05de33` |
| Previous deployed source SHA | `852900bf6e0d8e4165621503a3918a99a04e01b9` (runtime; tip `a461a99` was docs-only) |
| Previous generated application identifier | Next build id from prior OpenNext deploy (not equal to Git SHA) |
| Previous Worker version | `9ba29c8e-5567-4ef2-9a60-e463632eabb1` |
| Generated application identifier (this deploy) | `y1zSNUj8lv92fg68EHE2B` (Next/`BUILD_ID`; distinct from Git SHA) |
| Deployed Worker version | `0d8160e5-e0da-49c7-a507-4390fc8a011c` |
| Preview Worker | `athlete-houze-football-beta-preview` |
| Failure | After Clerk return to `/football`, legal-status UI showed “Could not verify document status”; Worker Error 1102 on authenticated `/football` POST and/or concurrent private-route prefetches; claim never submitted |
| Provenance | Reconciled — `852900b` is the Git commit that produced Worker `9ba29c8e…`; `a461a99` was docs-only verification of that deploy |
| Root cause | Combination: (1) cold `getLegalOnboardingStatusAction` Server Action shared the football page action entry with ownership/claim + Clerk/DB chunks (~300–400ms CPU); (2) ProductChrome prefetched expensive private routes (`/dashboard/passport` ~951ms CPU) during authenticated `/football` |
| Correction | Lightweight `GET /api/football/legal-status` (Clerk CPU bypass; env-only LEGAL_* read; zero Neon; small JSON DTO); Save Board uses fetch transport; isolated `legal-status-action.ts` fallback; `prefetch={false}` on ProductChrome `/dashboard` and `/dashboard/passport` |
| Legal gates | Preserved — READY only when authoritative LEGAL_* ready; unknown fails closed; claim still server-gated; no ownership before ready; no auto-acknowledgements |
| Request-count / CPU reduction | Status path: cold POST `/football` ~315–411ms CPU → warm GET `/api/football/legal-status` typically 3–10ms CPU (cold concurrent spike ≤174ms observed); private Passport prefetch no longer triggered from football chrome |
| Local verification | typecheck 0; lint 0 (5 pre-existing warnings); focused privacy/auth/first-paint 134; full suite 1008 pass / 2 skip; recruiting-engine 6 pass / 1 skip; build 0; `build:sites:preview` 0 (after Windows EPERM lock cleanup); `predeploy:preview` 26/26 |
| Remote legal-status matrix | **PASS** — sequential ×20, remount ×10, concurrency ×5, football render ×10; authenticated Clerk session matrix same; zero Error 1102; zero HTTP 500/503; READY on configured preview; response ≤369 bytes |
| Playwright harness | Stashed as `user-a-playwright-harness-before-football-post-cpu-fix` — not restored; full User A passes deferred |
| Production Worker / DNS / DB | Untouched (`athlete-houze` remains `309aae47-5090-4d7f-8ef0-f4b8a65a700f`) |
| Migration applied | No |

### Owned board hard-refresh stabilization (prior phase)

| Field | Value |
|-------|--------|
| Branch | `feat/mvp-static-shell` |
| Starting SHA | `9032593744c1c8d1ecdd479d46a4581f76c3c6c1` |
| Runtime fix SHA | `852900bf6e0d8e4165621503a3918a99a04e01b9` |
| Preview Worker | `athlete-houze-football-beta-preview` |
| Previous Worker version | `258ac9f6-eb3d-403a-8c0a-8ee7dce3abc0` |
| Deployed Worker version | `9ba29c8e-5567-4ef2-9a60-e463632eabb1` |
| Failure | Authenticated hard refresh of `/dashboard/recruiting-board/board` produced Cloudflare Error 1102 after successful Save Board claim; soft navigation after claim painted |
| Soft vs hard difference | Soft nav reused warm isolate + already-loaded client graph; hard refresh issued a cold protected RSC shell plus a second protected board API request that still statically imported the external-engine sync module graph and ran sequential Neon verification/proof reads |
| Dominant refresh-only cost | Cold Worker evaluation of the terminal board API import graph (`sync-external-engine-session` → adapter/contract/session-store) plus sequential Neon HTTP parsing of Best 25 / proof / verification rows; full package JSON was already removed by `d36122a` |
| Correction | `getOwnedRecruitingBoardFirstPaint()` single-pass auth + bounded summary; board GET uses first-paint service; lazy `import()` of external-engine sync only for building sessions; Workers verification query bounded to Best 25 target IDs; independent Best 25 + proof reads via `Promise.allSettled` |
| First-paint contract | Authorized athlete context + board status + ≤25 Best targets + verification state + draftCount + next-action inputs; no full package JSON, drafts bodies, weekly-plan detail, Journey, Passport, or Additional 75 |
| Neon budget | ≤7 HTTP calls per cold board API request (3 auth + 4 board projection) |
| Local verification | typecheck 0; lint 0 (5 pre-existing warnings); focused first-paint/summary/auth/session 93; full suite 989 pass / 2 skip; recruiting-engine 6 pass / 1 skip; build 0; `build:sites:preview` 0; `predeploy:preview` 26/26 |
| Remote hard-refresh matrix | **PASS** — page ×10 sequential, API ×10 repeated, page ×5 concurrent, large synthetic (25 targets), zero-target, cross-user 404; Worker tail `outcomes_exceeded=0`; measured cold page CPU ≈469ms → warm ≈20–100ms; API CPU ≈17–70ms |
| Error 1102 | **Zero** in authenticated matrix and shell smoke |
| Playwright harness | Remains stashed as `user-a-playwright-harness-before-board-refresh-cpu-fix` — not restored in this phase |
| Production Worker / DNS / DB | Untouched (`athlete-houze` remains `309aae47-5090-4d7f-8ef0-f4b8a65a700f`) |
| Migration applied | No |

### Owned Recruiting Board CPU / Error 1102 (prior phase)

| Field | Value |
|-------|--------|
| Branch | `feat/mvp-static-shell` |
| Preview Worker | `athlete-houze-football-beta-preview` |
| Failure | Cloudflare Error 1102 while rendering owned `/dashboard/recruiting-board/board` after successful Save Board claim |
| Classification | Worker resource/CPU pressure on owned-board path — not Save Board 503, not legal-status |
| Dominant cause (code-proven) | Workers `fetchSessionBundle` used session `SELECT *` (incl. fat `package_summary_json`) while skipping child rows (empty Best 25); board API hydrated full package shape; duplicated ownership Neon lookups across page + API |
| Correction | `loadOwnedBoardSummary` slim session + Best 25 `LIMIT 25` + proof + latest verifications + `draftCount`; board GET uses summary + terminal skip engine sync; drafts/plan via `?surface=`; auth relationship/user reuse; mutation responses return summary; targeted verify/status/tracker writes avoid package-child wipe |
| Application SHAs | `d36122a` (board summary path) → smoke harden follow-up on same branch |
| Preview Worker version | `258ac9f6-eb3d-403a-8c0a-8ee7dce3abc0` |
| Local verification | typecheck pass; focused vitest (summary + auth dedupe + session-store + ownership) pass |
| Preview deploy | **PASS** — `athlete-houze-football-beta-preview` workers.dev |
| Shell CPU probes | **PASS** — `npm run smoke:owned-board-cpu` ×10 sequential + ×5 concurrent board shells; zero Error 1102 body matches |
| Authenticated owned-board ×10 / User A Playwright ×3 | **Pending operator** — Playwright harness remains uncommitted; requires Clerk User A credentials |
| Production Worker / DNS / DB | Untouched |
| Migration applied | No |

### Save Board legal status loading (this phase)

| Field | Value |
|-------|--------|
| Starting SHA | `1a81c17a81cf76e6f5217f0fe5f7226650d6db21` |
| Preview Worker | `athlete-houze-football-beta-preview` |
| Failure | After Clerk return to `/football`, Save Board stayed on “Checking document status…”; claim never submitted |
| Classification | Client `statusLoaded` never terminated — `getLegalOnboardingStatusAction` promise had no rejection/`finally` path; remount/cancel after auth left loading indefinite |
| Correction | Explicit serializable `LegalOnboardingStatusResult` (`ready` \| `action_required` \| `retryable_error`); action always returns; Save Board derives CTA from contract with Retry + auth-transition refresh |
| Legal rules | Preserved — unknown/invalid payloads fail closed; claim still server-gated; no ownership before ready |
| Production Worker / DNS / DB | Untouched |
| Migration applied | No |

### Save Board 503 stabilization

| Field | Value |
|-------|--------|
| Starting SHA | `716ce3fb59710d87892d0060d3f0e745a9dbcc7d` |
| Preview Worker | `athlete-houze-football-beta-preview` |
| Previous Worker version | `72d7a178-0fe6-4653-b8f5-cee6f0a4a573` |
| Previous application SHA | `797b410bbf246e358fda65f675b8520a34c79a8d` |
| Failure | Authenticated Save Board Next.js server actions intermittently returned HTTP 503 on preview |
| Classification | Cloudflare Worker `exceededResources` termination → platform 503. During the failed User A window, analytics recorded 47 resource-exceeded invocations with 10,000µs median CPU time. The server action has no application 503 branch. |
| Dominant cause | Worker CPU pressure from full session/package JSON parsing plus repeated sequential Neon response parsing and optional Clerk `currentUser()` work |
| Correction | Lightweight intake-only read; skip optional Clerk profile fetch on Workers; atomically lock claim + create athlete + create `athlete_self` + link session + complete claim + write audits in one Neon HTTP statement; same-user completion is idempotent |
| Production Worker / DNS / DB | Untouched |
| Migration applied | No |

### Neon HTTP claim fallback (`797b410`)

| Field | Value |
|-------|--------|
| Starting SHA (this phase) | `69b4fa5af8311478cf081640890feb39f5d7133a` |
| Final deployed application SHA | `797b410bbf246e358fda65f675b8520a34c79a8d` |
| Preview Worker | `athlete-houze-football-beta-preview` |
| Preview URL | `https://athlete-houze-football-beta-preview.athlete-houze.workers.dev` |
| Worker version | `72d7a178-0fe6-4653-b8f5-cee6f0a4a573` |
| Original failure | Save Board reached `auth()` after middleware fix but claim failed with `No transactions support in neon-http driver` on Workers |
| Correction | `dbSupportsTransactions()` skips Drizzle transactions on Neon HTTP; sequential claim uses conditional `markClaimClaimed` replay gate |
| Clerk middleware on `/football` | PASS — preserved from `69b4fa5` |
| Anonymous intake + game plan (remote) | PASS — `/football` 200; `/api/healthz` 200; no CPU-limit during intake start |
| Preview DB claim integration (Workers driver) | PASS — `preview-claim-neon.integration.test.ts` creates user, athlete, `athlete_self`, session link; replay denied |
| Interactive Clerk User A browser smoke | **PENDING** — requires operator synthetic Clerk User A (sign-in, durability, sign-out) |
| Production Worker / DNS / DB | Untouched |
| Migration applied | No |

### Clerk public-route middleware fix (`69b4fa5`)

| Field | Value |
|-------|--------|
| Starting SHA (this phase) | `2d84ab62bbe27f0425a9b5558b386ba991983b04` |
| Final deployed application SHA | `69b4fa5af8311478cf081640890feb39f5d7133a` |
| Preview Worker | `athlete-houze-football-beta-preview` |
| Preview URL | `https://athlete-houze-football-beta-preview.athlete-houze.workers.dev` |
| Worker version | `d449b906-5c6f-43e2-a6c6-6dfa5c058829` |
| Original failure | Save Board server action called `auth()` on `/football` but outer middleware returned `NextResponse.next()` before `clerkMiddleware()` for all football lead-magnet paths |
| Correction | Route `/football` (page + server actions) through `clerkMiddleware()` without `auth.protect()`; keep `/api/football/*` and public build APIs on CPU bypass |
| Anonymous intake + game plan | PASS — no CPU-limit error; Save Board panel renders |
| Authenticated Save Board | **PARTIAL** — no `clerkMiddleware()` error; claim handler reached; fails on Neon HTTP transaction support (`No transactions support in neon-http driver`) |
| User A ownership completed | **NOT VERIFIED** — claim did not complete |
| Production Worker / DNS / DB | Untouched |
| Migration applied | No |

### Preview game-plan CPU stabilization (`33c0256`)

| Field | Value |
|-------|--------|
| Starting SHA (this phase) | `ffe9b30194bc4772784a346f437159f42f0a1a38` |
| Application SHAs | `46a459a` (Worker CPU path) → `33c0256` (client Save Board handoff) |
| Final deployed application SHA | `33c025664ec22df91c43f61852b349764dd0edb3` |
| Preview Worker | `athlete-houze-football-beta-preview` |
| Preview URL | `https://athlete-houze-football-beta-preview.athlete-houze.workers.dev` |
| Worker version | `9519655b-5117-4abc-b8aa-d7861c329100` |
| Original failure | `Worker exceeded CPU time limit` on public game-plan requests; Save Board never painted |
| Root cause | Clerk middleware CPU on every anonymous `/football` + `/api/football/*` poll; public projection not bounded; client URL remount blanked the result |
| Correction | Skip Clerk for anonymous lead-magnet surfaces; lightweight `resolvePublicGamePlanSession` (engine ≤1 call, building only); bound target scan; keep result client-side after intake |
| Sequential game-plan ×10 | PASS — 0 CPU-limit events, 0 unexplained 5xx, Save Board state present |
| Concurrent game-plan ×5 | PASS — 0 CPU-limit events |
| Engine unavailable | PASS — honest `engine_failed` / Build First; intake preserved; no fictional schools |
| Save Board visibility (User A stop) | PASS — panel renders; Sign in required; anonymous preview remains; ownership not created |
| Production Worker / DNS / DB | Untouched |
| Migration applied | No |

### Preview athlete ownership verification (`b61d9e6`)

| Field | Value |
|-------|--------|
| Starting SHA (this phase) | `28ae1950fe1acc0849156901919bee463f7d8cc9` |
| Final application SHA | `b61d9e6ee88da990c49ac8cb9d429a3ba2c85eff` |
| Preview Worker | `athlete-houze-football-beta-preview` |
| Preview URL | `https://athlete-houze-football-beta-preview.athlete-houze.workers.dev` |
| Worker version | `9be801ec-1428-4bba-9e02-fcbdf8c5a9f4` |
| `healthz` | `ok:true`, `APP_ENV=preview`, `dbConfigured:true`, `dbReachable:true` |
| Anonymous build → claim | PASS (HTTP 202; `claimToken` present; engine soft-fails against placeholder URL) |
| Automated ownership/claim tests | PASS (`ownership.test.ts` + auth identity/check slices) |
| Interactive User A / User B Clerk smoke | **NOT VERIFIED** — requires operator synthetic Clerk users + email/CAPTCHA boundary |
| Production Worker / DNS / DB | Untouched (`athlete-houze` remains `309aae47-5090-4d7f-8ef0-f4b8a65a700f`) |
| Historical `0003` empty-DB migrate | Remains production blocker |
| Counsel Privacy/Terms | Remains private-pilot blocker |

**Worker connectivity fixes in this phase (preview-only):**

- Allow Recruiting Board builds under `APP_ENV=preview` when external+db config is ready (keep `preview_readonly` / `demo_readonly` blocked).
- Use Neon serverless HTTP on Cloudflare Workers (`CLOUDFLARE_WORKERS=1`); strip `channel_binding` for Worker HTTP.
- Load recruiting sessions via singleton Neon SQL on Workers; skip child Drizzle SELECTs to stay under Worker subrequest limits.

### Preview ownership migration verification (`97271b8`)

| Field | Value |
|-------|--------|
| Candidate SHA | `97271b8547feb8c5cbdcdb4230e18954fc74e7a0` |
| Migration | `0018_authenticated_athlete_ownership` |
| Preview DB project | `broad-smoke-50912630` |
| Journal | `0018` present exactly once (hash match); no historical re-run |
| Production Worker / DNS / DB | Untouched |

---

## Candidate

| Field | Value |
|-------|--------|
| Branch | `feat/mvp-static-shell` |
| Starting SHA (ownership deploy phase) | `28ae1950fe1acc0849156901919bee463f7d8cc9` |
| Final deployed code SHA | `33c025664ec22df91c43f61852b349764dd0edb3` |
| Remote match | Local HEAD = `origin/feat/mvp-static-shell` |
| Working tree at deploy | Clean |

---

## Deployment

| Field | Value |
|-------|--------|
| Preview Worker | `athlete-houze-football-beta-preview` |
| Preview URL | `https://athlete-houze-football-beta-preview.athlete-houze.workers.dev` |
| Code deployment version | `9519655b-5117-4abc-b8aa-d7861c329100` |
| Code deployment time (UTC) | 2026-07-16 |
| Custom domains | **None** |
| Production routes | **None** on preview |
| Production Worker | Unchanged |

### Rollback / removal

```powershell
npx wrangler delete --config wrangler.preview.jsonc --name athlete-houze-football-beta-preview
```

Does not affect production Worker, production database, DNS, apex, or www.

---

## Preview database

| Field | Value |
|-------|--------|
| Provider | Neon (Postgres) |
| Project | `athlete-houze-football-beta-preview` (`broad-smoke-50912630`) |
| Database | `athlete_houze_football_beta_preview` |
| Schema posture | Journal head `0018_authenticated_athlete_ownership` |
| Ownership tables | `athlete_user_relationships`, `anonymous_athlete_claims`, `ownership_audit_events` |
| Production data copied | **No** |
| Production database touched | **No** |

**Schema warning (required):**

> Preview base schema was historically created using preview-only schema push because the historical migration chain fails at 0003 on an empty database. Migration 0018 was applied additively on the existing preview DB. This is not approved for production.

---

## Remaining before private-pilot readiness

- Complete interactive Clerk User A browser smoke (sign-in, durability, sign-out) — **claim path verified at `797b410`; operator synthetic User A still required for full E2E**
- Interactive User B ownership denial smoke on preview Clerk (operator)
- Live external recruiting engine URL for preview (placeholder currently soft-fails; claims still issue)
- Production migration-chain resolution for `0003` (separate phase)
- Counsel Privacy/Terms readiness for production private save
- Production deploy remains blocked

No legal compliance claim.

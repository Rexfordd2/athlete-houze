# Football Beta Preview Smoke Results

**Date:** 2026-07-14  
**Host:** `http://127.0.0.1:8787` (`npm run preview:sites`)  
**Commit base:** `ecc8ec7` + preview blocker fixes  
**Production deploy:** **Not run**  
**Production migrations:** **Not applied**

## Readiness gate

Proceeded with **local production-like preview only**. Production remains no-go (apex DNS, AuthN, counsel policy, pending `0015`–`0017`).

| Check | Result |
|-------|--------|
| Typecheck | Pass |
| Lint | Pass (3 pre-existing warnings) |
| Focused tests (support-team / journey / deployment / football-lead-magnet slices) | Pass |
| `build:sites` | Pass |
| `preview:sites` | Pass — `.dev.vars` loaded (secrets not committed) |

## Smoke matrix (28)

| # | Route / check | Expected | Actual | Result | Severity |
|---|---------------|----------|--------|--------|----------|
| 1 | `/` | Brand landing | Loads | Pass | None |
| 2 | `/football` | Lead magnet | Loads | Pass | None |
| 3 | Public intake | Form wizard | Present | Pass | None |
| 4 | Result | Preview or honest empty | Build storage timeout returns **JSON** friendly error (DB unreachable from Worker isolate) | Pass* | Major* |
| 5 | Save Board | Guardian gate | Unreachable until build succeeds | Fail blocked | Major |
| 6 | Sign-in | Honest demo path | No fake auth; Enter demo | Pass | None |
| 7 | Recruiting Board | Intake / recoverable | Loads | Pass | None |
| 8 | Honest empty targets | No fake live targets | Honest empty copy | Pass | None |
| 9 | College Fit shortlist | Shortlist or absence | Empty board hard-nav shows next-action + setup CTA | Pass | None |
| 10 | Next action | Primary action | Present | Pass | None |
| 11 | Comparison | Compare or empty | Honest empty until board built | Pass | None |
| 12 | Progressive profile | Soft ask | “Finish your athlete recruiting profile” | Pass | None |
| 13 | `/dashboard/journey` | Overview | Loads (timeout→empty onboarding) | Pass | None |
| 14 | Eight domains | Structure | All 8 domains shown | Pass | None |
| 15 | Parent invitation | Copy-link honesty | No false email sent | Pass | None |
| 16 | Coach permission | Gated / honest | Role invite framing | Pass | None |
| 17 | Draft-only | No auto-send | Draft Center honesty | Pass | None |
| 18 | Passport privacy | Demo-safe + invalid token | Passport OK; invalid share → **404** | Pass | None |
| 19 | Engagement stage | No fictional Stage 9 | Getting started / empty honest | Pass | None |
| 20 | `/dashboard/progress` | Loads | Loads | Pass | None |
| 21 | `/investors` | Evidence-controlled | Loads | Pass | None |
| 22 | Old redirects | recruiter-map / investor-package | 307/308 OK | Pass | None |
| 23 | Mobile 390 | No H-scroll | Pass | Pass | None |
| 24 | Keyboard focus | Visible CTA focus | Pass | Pass | None |
| 25 | Sign-out | N/A demo | N/A | Pass | None |
| 26 | Unauthorized | Operator 404 | 404 | Pass | None |
| 27 | Engine failure recovery | Recoverable | Dashboard timeout banner + board empty | Pass | None |
| 28 | Zero-safe-target | Honest empty | Honest empty / profile gate | Pass | None |
| — | `/api/healthz` | Safe JSON | `ok:true`, `dbReachable:false`, no secrets | Pass | None |

\*Full football Result **with engines + DB writes** requires a Worker-reachable Postgres (current preview has `dbConfigured:true` / `dbReachable:false`). Preview correctly refuses to hang and returns JSON.

## Known preview limitations (not production cut blockers for this pass)

1. Neon/`DATABASE_URL` often unreachable from local workerd → graph/boards time out safely.  
2. Soft client RSC navigations can intermittently 500 on Windows OpenNext; full document navigation is reliable.  
3. `.dev.vars` required for Wrangler secrets (copied from `.env.local`, gitignored).

## Verdict

**Preview QA: Pass with known issues** (investor/demo on local preview).  
**Production deploy: No-go.**  
**Private youth beta: No-go.**

# Football Beta — Smoke Test

**Purpose:** Manual + scripted verification after preview or production Worker deploy.  
**Do not treat fictional demo athletes as live traction.**  
**Phase 13 preview (2026-07-14):** local OpenNext preview smoke recorded in `docs/FOOTBALL_BETA_PREVIEW_SMOKE_RESULTS.md`. Production Worker deploy still not run.

Companion: `docs/FOOTBALL_BETA_RELEASE_CHECKLIST.md`, `scripts/deployment-smoke.ts`, `scripts/external-demo-qa.ts`.

---

## 0. Preconditions

- [ ] Intended release commit identified
- [ ] `SITE_URL` set to the host under test (workers.dev or apex)
- [ ] `DATABASE_URL` bound on Worker if dashboard SSR required
- [ ] Safety flags: mutations/operator/parse-existing/dev-seed **off** for public shares
- [ ] Tester will not enter real minor PII into durable stores

```powershell
$env:SITE_URL="https://athlete-houze.athlete-houze.workers.dev"
# After DNS: $env:SITE_URL="https://athletehouze.com"
```

---

## 1. Scripted smoke

| Step | Command | Pass criteria |
|------|---------|---------------|
| Deployment smoke | `npm run deployment:smoke` | No fail checks; output has no raw `DATABASE_URL` / `sk-` |
| External QA | `npm run external:qa` | Customer-facing routes documented in script return OK |
| Launch check | `npm run launch:check` | Aggregated gates pass (skips external when `SITE_URL` unset) |
| Health | `GET $SITE_URL/api/healthz` | JSON `ok`; **no** secrets |

---

## 2. Public route matrix

| Route | Expect | Notes |
|-------|--------|-------|
| `/` | 200 | Brand landing |
| `/football` | 200 | Lead magnet; no fictional school invent |
| `/privacy` | 200 | Placeholder until counsel; no compliance claim |
| `/terms` | 200 | Placeholder until counsel |
| `/privacy/request` | 200 | DSAR intake; no auto-delete |
| `/demo` | 200 | Demo hub |
| `/demo/walkthrough` | 200 | Labeled demo |
| `/investors` | 200 | Evidence-controlled; “not yet proven” where required |
| `/investor-package` | redirect/200 | Maps to investors |
| `/ecosystem-demo` | 200 | Vision / mock awareness |
| `/api/healthz` | 200 | Safe JSON |
| `/robots.txt` | 200 | Crawl hygiene ≠ ACL |

**Apex-only:** skip or mark blocked until DNS 100117 fixed.

---

## 3. Athlete product smoke (demo athlete only)

| Step | Expect |
|------|--------|
| `/dashboard` | 200; Overview hierarchy renders or safe empty — **not** `__next_error__` |
| `/dashboard/recruiting-board` | Intake or board empty/error states recoverable |
| Build board (if engine configured) | Progress UI; draft-only; no mailto/tel/SMS auto-send |
| College Fit shortlist | Explainable; no outcome guarantees |
| School compare (≤3) | Safe targets only |
| Weekly next action | Single primary action when session available |
| `/dashboard/recruiting-board/drafts` | No bulk auto-send |
| `/dashboard/recruiting-board/plan` | Structured actions |
| `/dashboard/journey` | Overview (not eight empty boards); empty/onboarding OK if Graph empty |
| `/dashboard/support-team` | Invite copy-link; no false “email sent” |
| `/dashboard/progress` | Evidence counts — not fictional Stage 9 live metrics |
| `/dashboard/passport` | Demo-safe; share links; **revoke** works |
| Share `/passport/share/[token]` | Share-safe projection only; revoked token rejected |

---

## 4. Operator / internal gates

| Step | Expect |
|------|--------|
| `/founder/demand-crm` without operator enable/token | Denied / not exposed |
| `/dashboard/gtm-proof`, `/pilot-proof`, `/deployment`, `/demo` | Same soft gate |
| `/api/recruiting-board/parse-existing` in production | Blocked unless `ENABLE_PARSE_EXISTING=true` |
| `/dev/health` | Off unless `ENABLE_DEV_HEALTH` |

---

## 5. Trust assertions (spot-check copy)

- [ ] No medical / recruiting **outcome guarantees**
- [ ] Demo / fictional surfaces visibly labeled
- [ ] Investor claims match registry (no improvised ARR)
- [ ] No client UI instructing users to open internal repo paths for privacy counsel (prefer contact/`/privacy/request`)
- [ ] Football analytics payloads scrub email/phone
- [ ] Capability URLs treated as sensitive (do not paste private boards into public slides)

---

## 6. Mobile and accessibility

Viewport: **390×844** and **1280×800**.

| Check | Pass |
|-------|------|
| No document-level horizontal scroll on board / journey / football / investors | |
| Primary CTAs reachable without hover-only | |
| Form labels / errors associated (football save, privacy request) | |
| Focus visible on interactive controls | |
| Compare UI stacked on small screens | |
| Support-team / Overview cards readable without card soup obstructing actions | |

---

## 7. Seed / data isolation

- [ ] Production share is not running `db:seed` against real user DB
- [ ] `ALLOW_DEMO_GRAPH_SEED` unset in production
- [ ] Real youth data never written under `DEMO_ATHLETE_ID`

---

## 8. Sign-off

| Field | Value |
|-------|-------|
| Date | |
| Tester | |
| Commit SHA | |
| Host (`SITE_URL`) | |
| Worker version ID | |
| Migrations applied on host DB | e.g. through `0014` / `0017` |
| Result | Pass / Pass with known issues / Fail |
| Known issues | |
| Ready for audience | Investor demo / Private pilot / Youth beta / None |

**2026-07-14 Phase 13 preview:** local `preview:sites` smoke signed in `docs/FOOTBALL_BETA_PREVIEW_SMOKE_RESULTS.md` — **Pass with known issues**. Production deploy still unsigned.

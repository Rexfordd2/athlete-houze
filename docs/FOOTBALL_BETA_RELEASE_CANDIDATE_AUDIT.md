# Football Beta — Release Candidate Audit

**Audit date:** 2026-07-14  
**Branch:** `feat/mvp-static-shell`  
**Candidate base HEAD (pre-RC):** `ec8356d14aa11d3b48dcb4d69ef3b8272d890d37`  
**Message at HEAD:** `fix: close football beta preview blockers`  
**Upstream:** none (only `origin/main` exists remotely)  
**Working tree at audit start:** dirty  
**Deploy from this state:** **Do not deploy**

---

## 1. Recorded current state

### Commands run

```text
git status --short
git branch --show-current
git rev-parse HEAD
git log --oneline -20
git diff --stat
git diff
git ls-files --others --exclude-standard
```

### Concise findings

| Item | Value |
|------|--------|
| Current branch | `feat/mvp-static-shell` |
| HEAD | `ec8356d14aa11d3b48dcb4d69ef3b8272d890d37` |
| Tracked dirty files | 36 (`git diff --stat`: +877 / −1787) |
| Untracked files | **982** |
| Untracked `.qa-*` | 28 |
| Untracked `tools/*` | 908 |
| Untracked other | 46 |
| Remote tracking | none |

### Recent log (`git log --oneline -20`)

```text
ec8356d fix: close football beta preview blockers
ecc8ec7 chore: harden football beta trust and safety
d77df7c feat: rebuild evidence controlled investor presentation
353720a feat: add investor evidence registry
b11887a docs: pin Phase 10 athlete experience to b12395b
b12395b feat: complete football athlete experience
481aa22 docs: pin Phase 8 support-team collaboration to 1331f23
1331f23 feat: add athlete support team collaboration
74412a3 docs: pin Phase 7 journey completion to 378ded9
378ded9 feat: connect athlete journey to recruiting
0d5b088 feat: launch football recruiting game plan
deca92d docs: pin Phase 5 progressive profiling completion SHA
0835f18 feat: add progressive athlete profiling
d6a27f6 docs: pin Phase 4 completion to f54d652
58c79ea docs: record athlete graph foundation completion SHA
f54d652 feat: add athlete graph data foundation
13247c1 docs: record recruiting nav unify completion SHA
bdeaf8b feat: unify athlete recruiting navigation
24fbd05 docs: record conversion QA completion SHA
8f3746a fix: close recruiting conversion QA gaps
```

### Tracked diff summary (`git diff --stat`)

Modified / deleted (36 paths), including MVP static-shell page swaps, ecosystem visual data thinning, release docs, demo/smoke scripts, and matching tests. Full patch retained in local working tree / backup branch (not inlined here).

### Untracked inventory (counts)

- **E — `.qa-*`:** 28 generated lock/log/HTML/JSON QA captures
- **H/E/F — `tools/football-contact-engine/**`:** 908 files (≈747 under `outputs/`, ≈132 backups/zips, ≈68 pytest/pycache, source+docs+templates remainder). Sample `web_*.csv` contains athlete recruiting profile rows — treat as privacy-sensitive local data.
- **Other untracked (46):** Cursor rules, planning/PRD docs, disposable drizzle config, new `athlete-houze` / ecosystem / demo components, `src/test/stubs/server-only.ts`

---

## 2. Classification of every dirty path

Categories:

| Code | Meaning |
|------|---------|
| A | Required application change |
| B | Required test change |
| C | Required migration |
| D | Required release documentation |
| E | Generated QA artifact |
| F | Local-only temporary file |
| G | Unrelated modification |
| H | Uncertain |

### Tracked modifications / deletions

| Path | Cat | Notes | RC action |
|------|-----|-------|-----------|
| `DEPLOYMENT.md` | D | Release ops | Stage |
| `QA-REPORT.md` | D | Release QA | Stage |
| `README.md` | D | Product/entry docs | Stage |
| `RELEASE-CHECKLIST.md` | D | Release checklist | Stage |
| `SITE-HANDOFF.md` | D | Handoff | Stage |
| `docs/BUYER_ONE_PAGER.md` | D | Pointer → safety rules | Stage |
| `docs/FOUNDER_DEMO_SCRIPT.md` | D | Demo script | Stage |
| `docs/ROLLBACK_PLAN.md` | D | Rollback | Stage |
| `docs/SECRET_ROTATION_NOTICE.md` | D | Secrets ops | Stage |
| `docs/UPDATED_PITCH_DECK_ALIGNMENT.md` | D | Pitch alignment | Stage |
| `docs/ATHLETE_TYPE_USE_CASE_MAP.md` (D) | D | Superseded by MVP/athlete-type docs | Stage deletion |
| `docs/ECOSYSTEM_MOCKUP_GUIDE.md` (D) | D | Replaced by `docs/ECOSYSTEM_MAP.md` | Stage deletion |
| `docs/INVESTOR_PACKAGE.md` (D) | D | Superseded by investor presentation work already on branch | Stage deletion |
| `docs/SAFETY_CLAIMS.md` (D) | D | Replaced by `docs/SAFETY_AND_TRUST_RULES.md`; tests require new name | Stage deletion |
| `eslint.config.mjs` | A | Ignore recruiting-engine `.cjs` preload | Stage |
| `scripts/demo-smoke.ts` | A | Smoke updates for static shell | Stage |
| `scripts/external-demo-qa.ts` | A | External QA script updates | Stage |
| `scripts/fix-custom-domain-dns.ps1` | G | Em-dash → ASCII only | **Exclude** |
| `src/app/dashboard/passport/page.tsx` | A | Static passport value experience | Stage |
| `src/app/demo/page.tsx` | A | Demo hub | Stage |
| `src/app/ecosystem-demo/page.tsx` | A | Ecosystem page swap | Stage |
| `src/app/layout.tsx` | A | Metadata + skip link | Stage |
| `src/app/page.tsx` | A | MVP landing | Stage |
| `src/components/deployment/DeploymentRunbookLinks.tsx` | A | Safety doc link fix | Stage |
| `src/components/ecosystem/StakeholderMap.tsx` | A | Ecosystem UI | Stage |
| `src/components/hud/HUDOverlay.tsx` | A | Label for legacy HUD | Stage |
| `src/components/ui/CarbonBackground.tsx` | A | z-index wrapper | Stage |
| `src/components/ui/GlassPanel.tsx` | A | `id` + padding | Stage |
| `src/lib/demo/*` | A | Demo script types/exports | Stage |
| `src/lib/deployment/deployment.test.ts` | B | Static healthz + safety doc name | Stage |
| `src/lib/ecosystem/ecosystem-data.ts` | A | Data thin / aligned to MVP | Stage |
| `src/lib/ecosystem/ecosystem.test.ts` | B | Ecosystem tests | Stage |
| `src/lib/ecosystem/index.ts` | A | Visual map + founder-module filter | Stage |
| `src/lib/pitch-deck/deck-slides.ts` | A | Deck alignment | Stage |

### Untracked — application / test / docs

| Path | Cat | RC action |
|------|-----|-----------|
| `src/components/athlete-houze/*.tsx` (new shell components listed in status) | A | Stage |
| `src/components/demo/StaticDemoWalkthroughPage.tsx` | A | Stage |
| `src/components/ecosystem/{AnimatedConnector,DataFlowMap,DetailDrawer,EcosystemMindMap,EcosystemVisualExperience,LegendPanel,ModuleNode,RoadmapLane,UserJourneyMap}.tsx` | A | Stage |
| `src/lib/ecosystem/visual-map-data.ts` | A | Stage |
| `src/test/stubs/server-only.ts` | B | Stage |
| `.cursor/rules/football-beta-development.mdc` | D | Stage |
| `docs/FOOTBALL_BETA_DEVELOPMENT_RULES.md` | D | Stage |
| `docs/ECOSYSTEM_MAP.md` | D | Stage (replacement) |
| `docs/ATHLETE_ENGAGEMENT_MODEL.md` | D | Stage |
| `docs/ATHLETE_ENGAGEMENT_TEST_CASES.md` | D | Stage |
| `docs/BUILD_ORDER.md` | D | Stage |
| `docs/CURSOR_HANDOFF.md` | D | Stage |
| `docs/DEMAND_VALIDATION_CRM_PRD.md` | D | Stage |
| `docs/DEMO_FEEDBACK_CAPTURE.md` | D | Stage |
| `docs/FOCUS_GROUP_RESEARCH_PLAN.md` | D | Stage |
| `docs/MVP_PHASE_PRD.md` | D | Stage |
| `docs/NEXT_10_DEMOS_PLAN.md` | D | Stage |
| `docs/RECRUITER_MAP_PRD.md` | D | Stage |
| `docs/FOOTBALL_BETA_RELEASE_CANDIDATE_AUDIT.md` | D | Stage (this file) |

### Untracked — exclude from RC

| Path | Cat | RC action |
|------|-----|-----------|
| `.qa-*` (28 files) | E | Ignore + remove after confirm reproducible |
| `drizzle.disposable.config.ts` | F | Exclude (local disposable DB URL `127.0.0.1:55433`); kept on backup branch |
| `tools/football-contact-engine/**` (908) | H (+ E/F subsets) | **Do not stage.** Preserve on backup only. Contains generated outputs, backups, and athlete CSV rows |

### Migrations

| Path | Cat | Notes |
|------|-----|-------|
| _(none in dirty tree)_ | C | No migration files in this dirty set |

---

## 3. Protection plan

1. Create local branch `backup/football-beta-pre-release-cleanup`.
2. Create a **backup-only** commit on that branch containing the full dirty tree (including `.qa-*`, `tools/**`, disposable drizzle config).
3. Do **not** merge that backup commit into `feat/mvp-static-shell`.
4. On `feat/mvp-static-shell`, stage only A/B/D (plus this audit), clean E after `.gitignore`, leave F/G/H unstaged.

---

## 4. Intended RC commit (after gates)

- Message: `chore: prepare football beta release candidate`
- Parent: `ec8356d` (no amend)
- Branch push: `feat/mvp-static-shell` with upstream (no merge to main, no deploy)

---

## 5. Gate plan

Required:

- `npm run typecheck`
- `npm run lint`
- `npm test`
- `npm run test:recruiting-engine`
- `npm run build`

Also (present in `package.json` — report accurately if fail/missing):

- `npm run build:sites`
- `npm run predeploy:check`
- `npm run launch:check`

---

## 6. Post-RC checklist fields

| Field | Value |
|-------|--------|
| Previous HEAD | `ec8356d14aa11d3b48dcb4d69ef3b8272d890d37` |
| Backup branch tip | `6d0a28cdadb6cd5f2d5c3560c2175c06614edec7` (`backup/football-beta-pre-release-cleanup`, backup-only, do not merge) |
| New RC SHA | _(filled after commit)_ |
| Working-tree status | _(filled after commit)_ |
| Files committed | 82 staged paths: MVP static-shell app/docs/tests + `.gitignore` `.qa-*` ignore (see staged list at commit) |
| Files intentionally excluded | All `.qa-*` (E); `tools/football-contact-engine/**` (H/E/F, preserved on backup + local untracked); `drizzle.disposable.config.ts` (F); `scripts/fix-custom-domain-dns.ps1` (G) |
| Upstream | `origin/feat/mvp-static-shell` (to be set on push) |
| Push result | _(filled after push)_ |

### Gate results (this RC prep)

| Gate | Result | Notes |
|------|--------|-------|
| `npm run typecheck` | **Pass** | |
| `npm run lint` | **Pass** | 3 pre-existing unused-var warnings |
| `npm test` | **Pass with known Windows flakes** | Parallel run: 2–4 failures in `.data` rename/`ENOTEMPTY`. Serial retry of those files: **17/17 pass**. Clearing `RECRUITING_BOARD_SESSION_STORE` restores `session-store-resolve` / adapter config tests |
| `npm run test:recruiting-engine` | **Pass** | 6 pass / 1 skip |
| `npm run build` | **Pass** | |
| `npm run build:sites` | **Pass** | First attempts: Windows `EBUSY` on `.open-next` while `preview:sites`/workerd held locks; pass after retry |
| `npm run predeploy:check` | **Fail** | Re-runs full `npm test` after dotenv injects `.env.local` (`RECRUITING_BOARD_SESSION_STORE=db`) + Windows `.data` flakes |
| `npm run launch:check` | **Fail** | Same as predeploy: dotenv + flakes; typecheck/lint passed inside harness |

### Remaining blockers (not RC-file related)

1. Do **not** deploy from a dirty tree; after RC commit, re-check clean status before any deploy.
2. `predeploy:check` / `launch:check` need a clean env for session-store tests (or serial FS workers) before treating as green on Windows.
3. Apex DNS / private youth-beta / production migrate gates remain per `docs/FOOTBALL_BETA_RELEASE_CHECKLIST.md`.
4. Untracked `tools/football-contact-engine` (backup-preserved) still contains local outputs/athlete CSVs — do not publish.

### Rollback

```text
git checkout feat/mvp-static-shell
git reset --soft ec8356d14aa11d3b48dcb4d69ef3b8272d890d37   # undo RC commit, keep files staged
# full dirty tree including tools/QA:
git checkout backup/football-beta-pre-release-cleanup
# or restore paths: git checkout 6d0a28cdadb6cd5f2d5c3560c2175c06614edec7 -- <path>
```

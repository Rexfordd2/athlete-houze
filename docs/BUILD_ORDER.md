# Build Order — Athlete Houze MVP

Sequential implementation plan. Complete each step before moving to the next unless noted otherwise.

---

## 1. Repo reset and docs

**Status:** This pass (docs-first)

**Tasks:**

- Create feature branch `feat/mvp-docs-reset`
- Write 8 canonical docs (MVP PRD, ecosystem map, recruiter map, CRM, focus groups, safety, build order, handoff)
- Update README for MVP direction
- Delete superseded sprint docs
- Preserve deployment config, scripts, tests, lockfile

**Do not:** Remove campus app code yet; change wrangler/open-next/package scripts.

**Exit criteria:** Docs complete, README updated, quality gates pass.

---

## 2. Static MVP shell

**Goal:** Replace Virtual Performance Campus homepage with public-safe Demo Hub.

**Tasks:**

- Replace `src/app/page.tsx` / `CampusHome` with MVP shell linking to `/demo`, `/dashboard`, `/ecosystem-demo`, `/investor-package`
- Update root `layout.tsx` metadata — remove "virtual performance campus" keywords
- Update dashboard nav — replace "Campus" link with "Home" or "Demo Hub"
- Remove or archive campus-only components: `CampusHome`, `CampusMap3D`, `CampusScene`, `HUDOverlay`, `BuildingGrid`, `BuildingModal`, `CinematicHero` (campus variant)
- Retain `buildingId` references in `src/lib/ecosystem/ecosystem-data.ts`
- Consider removing `@react-three/*` and `three` deps after campus 3D removal

**Routes after step:**

| Route | Purpose |
|-------|---------|
| `/` | MVP Demo Hub (new) |
| `/demo` | Public-safe founder demo |

**Exit criteria:** `/` no longer renders 3D campus; build and tests pass.

---

## 3. Ecosystem Vision Mockup

**Goal:** Refine static future-state walkthrough.

**Tasks:**

- Review `/ecosystem-demo` copy against [ECOSYSTEM_MAP.md](./ECOSYSTEM_MAP.md)
- Ensure all sections labeled "Future-State Mockup"
- Link from new homepage and `/demo`
- Update `ecosystem-data.ts` if module taxonomy changed

**Exit criteria:** Mockup aligns with ecosystem map; presentation order documented.

---

## 4. Athlete Passport mock

**Goal:** Refine passport as core proof artifact.

**Tasks:**

- Align `/dashboard/passport` UI copy with [SAFETY_AND_TRUST_RULES.md](./SAFETY_AND_TRUST_RULES.md)
- Verify proof cards, assessment report, publish/share flows
- Ensure `/passport/share/[token]` audience views are public-safe

**Exit criteria:** Demo route map step 3 passes readiness checks.

---

## 5. Athlete Graph mock object

**Goal:** Clarify graph as moat narrative in dashboard.

**Tasks:**

- Refine athlete graph display on `/dashboard`
- Document graph nodes/edges in code comments or types
- Connect graph context to momentum and autopilot

**Exit criteria:** Graph visible in command center; tests pass.

---

## 6. Momentum Scores

**Goal:** Refine momentum as documented activity signals.

**Tasks:**

- Review momentum gauge and score breakdown on `/dashboard`
- Ensure copy avoids outcome/clinical claims
- Verify `compute-momentum-scores` tests

**Exit criteria:** Momentum displays with safe language; tests pass.

---

## 7. Autopilot Plan

**Goal:** Refine today's missions and AI Growth Staff layer.

**Tasks:**

- Review autopilot actions, orchestration panel, agent runs
- Ensure notification drafts labeled draft-only
- Verify `mvp-guards` block mutations in `demo_readonly`

**Exit criteria:** Demo route map steps 1–2 pass readiness checks.

---

## 8. Demand Validation CRM mock

**Goal:** Align GTM proof with [DEMAND_VALIDATION_CRM_PRD.md](./DEMAND_VALIDATION_CRM_PRD.md).

**Tasks:**

- Add stakeholder category tags to contact model if missing
- Label demo-seeded contacts clearly
- Verify proof metrics definitions match PRD
- No auto-send outreach

**Exit criteria:** GTM proof dashboard matches CRM PRD; investor package labels demo data.

---

## 9. Football Recruiter Map mock

**Goal:** Add contact intelligence mock per [RECRUITER_MAP_PRD.md](./RECRUITER_MAP_PRD.md).

**Tasks:**

- Create `/dashboard/recruiter-map` route
- Seed football contacts from public-directory examples
- Display source URL, last verified, confidence score, do-not-contact
- No outreach automation

**Exit criteria:** Football contacts browsable; safety copy present; tests added.

---

## 10. Multi-Sport config

**Goal:** Sport expansion framework for recruiter map.

**Tasks:**

- Add `SportConfig` types and seed configs (football enabled, others stubbed)
- UI sport selector (disabled sports show "coming soon")
- Document expansion order in RECRUITER_MAP_PRD

**Exit criteria:** Config layer exists; football remains only enabled sport.

---

## 11. Investor Package

**Goal:** Deck-aligned proof with honest traction labeling.

**Tasks:**

- Align `/investor-package` with MVP PRD module 11
- Separate demo walkthrough data from evidenced records
- Cross-link to pilot/GTM proof dashboards

**Exit criteria:** Investor package passes public proof safety check.

---

## 12. Pilot / GTM Proof

**Goal:** Harden proof dashboards for founder demos.

**Tasks:**

- Review `/dashboard/pilot-proof` funnel metrics
- Review `/dashboard/gtm-proof` pipeline and discovery log
- Ensure `seedDemo*` data labeled throughout
- Update `docs/FOUNDER_DEMO_SCRIPT.md` if routes changed

**Exit criteria:** Demo route map steps 4–5 pass readiness checks.

---

## 13. Deployment readiness

**Goal:** Operator diagnostics for Cloudflare/OpenNext deploys.

**Tasks:**

- Verify `/dashboard/deployment` smoke checks
- Confirm `npm run deployment:smoke` and `predeploy:check` work
- Update DEPLOYMENT.md route verification if homepage changed

**Exit criteria:** Deployment dashboard green; workers.dev routes verified.

---

## 14. Tests and public safety checks

**Goal:** Full quality gate pass with safety enforcement.

**Tasks:**

- `npm run lint`
- `npm run typecheck`
- `npm run test` (including `mvp-guards`, `proof-package`, `ecosystem`, `demo`)
- `npm run build` / `npm run build:sites`
- Run `proof-package` public safety check
- Grep codebase for banned claims in public copy
- Update QA-REPORT.md and SITE-HANDOFF.md

**Exit criteria:** All gates pass; no banned claims on public routes; CURSOR_HANDOFF updated.

---

## Quality gate commands

```bash
npm run lint
npm run typecheck
npm run test
npm run build
npm run predeploy:check      # includes smoke if DATABASE_URL set
npm run deployment:smoke
npm run demo:smoke
```

---

## Related documentation

- [MVP_PHASE_PRD.md](./MVP_PHASE_PRD.md)
- [CURSOR_HANDOFF.md](./CURSOR_HANDOFF.md)
- [DEPLOYMENT.md](../DEPLOYMENT.md)

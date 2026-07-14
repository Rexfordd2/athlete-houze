# Football Lead Magnet Funnel

**Route:** `/football`  
**Primary CTA:** Build Your Free Football Recruiting Game Plan  
**Phase:** 6 — Public football recruiting lead magnet  
**Status:** Implemented (additive)

---

## Goal

Give athletes and parents **immediate recruiting value** from a short anonymous intake before asking for a full profile — while keeping the contact lake private and never inventing schools.

---

## Funnel stages

| Stage | Surface | Value delivered | Conversion cue |
|-------|---------|-----------------|----------------|
| 1. Land | `/football` hero | Promise of diagnosis + limited real preview | Primary CTA |
| 2. Intake | Same route, wizard | ~60–90s public recruiting facts (reuse board intake) | “Build Your Free Football Recruiting Game Plan” |
| 3. Build | Engine session (existing `/api/recruiting-board/build`) | Real engine job / durable session | Progress copy — no fictional schools while waiting |
| 4. Result | Public game-plan projection | Stage diagnosis, readiness, proof, 3 actions, ≤3 school cards | Explain save unlocks |
| 5. Progressive ask | One optional enrichment (no completion % strip) | Soft improvement without full profile | Continue / dismiss |
| 6. Save board | Consent + guardian path for HS | Promote session into Recruiting Board resume | `/dashboard/recruiting-board/board?session=` |

Anonymous work is preserved in `sessionStorage` (`athlete-houze-football-anon-session`) across refresh. Explicit save promotes the same session id into the existing Recruiting Board local resume key — **no new auth stack**.

---

## Required initial result fields

| Field | Source |
|-------|--------|
| Recruiting-stage diagnosis | Deterministic from intake + safe target count |
| Limited safe target preview | Engine Best 25 only, capped at 3, scrubbed |
| Strongest known proof | Film / profile / GPA band signals |
| Proof gaps | Intake gaps + engine missing-proof rows |
| Three immediate actions | Readiness + gaps + youth path |
| Readiness state | `Ready to Contact` · `Contact Carefully` · `Build First` |
| What would improve the result | Deterministic improvement hints |

---

## Readiness states

| State | Meaning |
|-------|---------|
| **Ready to Contact** | Public proof + comparatively clean preview targets — still verify official pages; never auto-send |
| **Contact Carefully** | Targets exist but proof gaps, fallback/stale flags, or warnings remain |
| **Build First** | No safe engine targets, build failed, or still building |

---

## Anonymous / privacy rules

- Do **not** expose the full contact lake or bulk contact data
- Do **not** encourage mass outreach
- Do **not** expose private athlete/parent contact fields
- Show a **limited** target preview (max 3)
- Use **real engine data only**
- Otherwise show an honest empty / board-build / engine-failed state
- **Never** silently use fictional schools (dev-seed sessions are rejected on the public projection API)
- School cards show safe institutional fields only — **no raw contact URLs** on the public card
- Outreach drafts are never included in the public game-plan API

Public projection API: `GET /api/football/game-plan/[sessionId]`

---

## School card fields (safe)

- Organization
- Level
- Location
- Why it may fit
- Fit tier
- Source quality
- Contact-path type
- Verification
- Last verified
- Readiness
- Missing proof
- Next action
- Warnings

---

## Save-board conversion

1. Explain what saving unlocks (full board, verify workflow, draft-only tools, weekly next action, resume)
2. Record consent (`localStorage` consent record + checkboxes)
3. Use **existing** production board continuity: durable recruiting session id + `writeStoredRecruitingSessionId` — do not invent passwords/JWT login
4. Guardian-aware flow for high-school / youth path (progressive `guardianPathAcknowledged`)
5. Preserve anonymous session work by promoting the same session id

---

## Analytics (no PII)

Events (sessionStorage ring buffer + `athlete-houze-football-analytics` CustomEvent):

- `football_page_view`
- `intake_started`
- `intake_completed`
- `result_viewed`
- `board_save_started`
- `board_saved`
- `progressive_module_opened`
- `progressive_module_completed`
- `first_school_added`
- `first_action_completed`

Payload may include readiness, stage id, mode, preview count, youth flags, module id — **never** emails, phones, names, school ids, or URLs.

---

## Code map

| Area | Path |
|------|------|
| Route | `src/app/football/page.tsx` |
| UI | `src/components/football/*` |
| Lib | `src/lib/football-lead-magnet/*` |
| Public API | `src/app/api/football/game-plan/[sessionId]/route.ts` |
| Intake reuse | `RecruitingIntakeForm` (CTA overrides) |
| Progressive ask | `ProgressiveProfilePanel` with `hideCompletionGroups` |

---

## Tests

`src/lib/football-lead-magnet/football-lead-magnet.test.ts` covers:

- Anonymous-safe real result
- Empty / no-result state
- Engine failure
- No fictional fallback
- Preview limit
- Save consent / minor guardian gate
- Analytics payload scrubbing

Manual / smoke: refresh resume, mobile layout, build when engine unavailable.

---

## Rollback

1. Remove or unpublish `/football` route and `/api/football/game-plan/*`
2. Remove `src/lib/football-lead-magnet` and `src/components/football`
3. Revert ProductChrome football nav link if undesired
4. Recruiting Board and progressive-profile engines remain intact

No migration required for this phase.

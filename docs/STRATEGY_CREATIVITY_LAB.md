# Strategy and Creativity Lab

**Status:** Strategy Lab helpers + Journey UI panel implemented — experiments persist as Graph evidence metadata  
**Phase:** Football beta Phase 7 — Edge posture inside the eight-domain Journey  
**Authority:** [`FOOTBALL_BETA_DEVELOPMENT_RULES.md`](./FOOTBALL_BETA_DEVELOPMENT_RULES.md), [`SAFETY_AND_TRUST_RULES.md`](./SAFETY_AND_TRUST_RULES.md)  
**Related:** [`JOURNEY_RECRUITING_DECISION_RULES.md`](./JOURNEY_RECRUITING_DECISION_RULES.md), [`ATHLETE_GRAPH_DATA_MODEL.md`](./ATHLETE_GRAPH_DATA_MODEL.md), [`PROGRESSIVE_PROFILE_RULES.md`](./PROGRESSIVE_PROFILE_RULES.md), [`ATHLETE_DATA_VISIBILITY_MATRIX.md`](./ATHLETE_DATA_VISIBILITY_MATRIX.md)

The Strategy and Creativity Lab is the **Edge** workspace of the Athlete Journey: expand a dominant strength through strategy, creativity, and controlled variation — with evidence and lessons — without pretending experiments are live recruiting outcomes.

Primary implementation: `src/lib/athlete-journey/strategy-lab.ts` + `StrategyCreativityLabPanel` on `/dashboard/journey`.

---

## 1. Design verdict

| Check | Result |
|-------|--------|
| Additive? | **Yes** — Lab experiments as Graph evidence/observations + optional later table |
| When allowed? | Floor clear **and** Gap count ≤ 1 (see Journey decision rules §3.1) |
| Engine / Board contracts? | Untouched — Lab may *cite* film/proof gaps; never rewrite engine packages |
| Passport? | Lessons and clips become share candidates only via existing approval allowlist |
| AI ranking of experiments? | **No** — deterministic eligibility + athlete/coach-selected variation from catalogs |
| This pass implements UI/code? | **No** |

---

## 2. Purpose and non-purpose

### 2.1 Purpose

1. Name one **dominant strength** the athlete can honestly claim today.
2. Situate that strength in a **competitive context** (level, scheme, role).
3. Run a small **variation tested** (one change at a time).
4. Capture **athlete reasoning** (why this variation).
5. Record a factual **result** with **evidence**.
6. Extract a **lesson** and schedule a **next experiment**.

### 2.2 Non-purpose

- Not a second Recruiting Board or contact engine
- Not clinical movement science or medical clearance
- Not a promise that creativity produces scholarships
- Not mass A/B testing of cold outreach copy without human control
- Not an eight-domain essay form dumped onto `/dashboard/recruiting-board`

---

## 3. Current behavior to extend (baseline)

| System | Relevant today | Lab stance |
|--------|----------------|------------|
| Eight Graph domains | Catalog + observations/evidence/goals/barriers | Lab rows map primarily to `sport_skill_iq`, `game_processing`, `physical_capacity`, `opportunity_identity` |
| Progressive `journey_context` | Habits, availability, goal refresh | May trigger “ready for Edge?” ask — does not own Lab UX |
| Board film / proof gaps | `proof_gap`, film status | Floor/Gap: fix film honesty before packaging Lab results as proof |
| Coach verification | Coach cannot be self-claimed | Lab “result” used for passport requires coach/trainer when athletic claim |
| Autopilot | Action bindings per domain | Lab next experiment may bind a draft Autopilot action |
| Barriers | `not_commitment_evidence` | Open Floor barriers **pause** new Lab starts |

---

## 4. Experiment record contract (mandatory fields)

Every Lab experiment — stored later as Graph evidence `metadata.lab_experiment` and/or a dedicated additive table — **must** include:

| Field | Type | Meaning |
|-------|------|---------|
| `experimentId` | string (uuid) | Stable id |
| `athleteId` | uuid | Owner |
| `status` | `planned` \| `in_progress` \| `completed` \| `abandoned` \| `archived` | Lifecycle |
| `dominantStrength` | object | See §5 |
| `competitiveContext` | object | See §6 |
| `variationTested` | object | See §7 |
| `athleteReasoning` | string (≤2000) | Athlete’s why; non-medical |
| `result` | object | See §8 |
| `evidence` | object | See §9 |
| `lesson` | string (≤2000) | What we learned; factual tone |
| `nextExperiment` | object \| null | See §10 |
| `confidence` | `high` \| `medium` \| `low` \| `insufficient_data` | Same policy as Journey decisions |
| `visibility` | `athlete_data_visibility` | Default `support_team` / `coach_relevant` |
| `actionOwner` | owner enum | Who drives the next step |
| `reviewDate` | ISO date | Next check-in |
| `linkedDomains` | domain keys[] | 1–3 domains max |
| `recruitingEffect` | effect key + description | Usually `identity_narrative` or `none` until verified |
| `createdAt` / `updatedAt` | timestamptz | Audit |

Product surfaces must show these eight narrative beats clearly:

1. Dominant strength  
2. Competitive context  
3. Variation tested  
4. Athlete reasoning  
5. Result  
6. Evidence  
7. Lesson  
8. Next experiment  

---

## 5. Dominant strength

### 5.1 Shape

```ts
interface DominantStrength {
  label: string;                 // e.g. "Separation on intermediate routes"
  domain: AthleteGraphDomain;    // primary domain
  attributeKeys?: string[];      // optional Graph catalog keys
  whyDominant: string;           // evidence-backed sentence
  claimLevel: "emerging" | "consistent" | "verified";
}
```

### 5.2 Deterministic eligibility for `claimLevel`

| claimLevel | Requires |
|------------|----------|
| `emerging` | Athlete self-report **or** single coach note; Lab allowed for practice only |
| `consistent` | ≥2 observations/trends in window **or** repeated film notes without contradiction |
| `verified` | Coach/trainer source **or** assessment link **or** approved share-safe evidence |

Passport-facing narrative may use Lab output only when strength `claimLevel = verified` **and** passport allowlist rules pass. Emerging/consistent stay `support_team` / `coach_relevant`.

### 5.3 Selecting the dominant strength (rules)

1. Prefer strengths in domains already Green/Building with Floor clear.
2. If Gap domains include the same trait the athlete wants as Edge, force Gap close first (e.g. missing full-game film before “creative route variation” packaging).
3. Exactly **one** active dominant strength per in-progress experiment.
4. Do not invent a strength from empty Graph — offer catalog chips + “not sure” → progressive ask, not Lab start.

---

## 6. Competitive context

```ts
interface CompetitiveContext {
  footballType?: string;         // reuse board intake when present
  position: string;
  currentLevel: string;
  schemeOrRoleNote?: string;     // e.g. "slot in bunch", "boundary corner"
  opponentOrSituationalNote?: string; // e.g. "vs press", "3rd & medium"
  seasonPhase?: "offseason" | "preseason" | "in_season" | "transfer_window" | "unknown";
}
```

### Rules

- Prefill from Recruiting Board intake when session exists; do not fork vocabularies.
- Context is **descriptive**, not a College Fit score rewrite.
- Youth contexts raise guardian visibility for experiment summaries when notes touch academics/logistics (rare for Lab; still enforce matrix).

---

## 7. Variation tested

```ts
interface VariationTested {
  catalogKey?: string;           // from §11 catalogs
  summary: string;               // one change only
  domainFocus: AthleteGraphDomain;
  trainingOrGame: "training" | "walkthrough" | "game" | "film_only";
  constraints: string[];         // e.g. "no added contact volume", "Floor recovery must stay clear"
}
```

### Rules

1. **One primary variation per experiment.** Compound changes → split into nextExperiment.
2. If `recovery_availability` Floor is active, only `film_only` or cognitive walkthrough variations allowed.
3. Variations must not require private PII, illegal contact scraping, or auto messages to coaches.
4. Outreach-copy variations (message creativity) are allowed as `opportunity_identity` experiments but remain **draft-only** and human-sent.

---

## 8. Result

```ts
interface ExperimentResult {
  outcome: "improved" | "unchanged" | "regressed" | "inconclusive" | "not_run";
  summary: string;               // factual
  observedAt?: string;           // ISO
  metrics?: Array<{ attributeKey: string; value: number | string; unit?: string }>;
}
```

### Rules

- `inconclusive` / `not_run` are first-class — never coerce to `improved`.
- `regressed` may emit Journey Floor/Gap decisions (e.g. workload) but does not invent injury claims.
- Results do not auto-update College Fit ranking.

---

## 9. Evidence

```ts
interface ExperimentEvidence {
  kind: "metric" | "note" | "media_ref" | "assessment" | "recruiting_citation" | "engagement" | "other";
  refs: Array<{ entityType: string; entityId: string }>;
  summary: string;               // non-PII; public film URLs only when linking media
  passportEligible: boolean;     // computed — true only if allowlist path possible
}
```

### Rules

- Prefer linking existing `athlete_graph_evidence`, performance assessments, or Board-safe public film URLs.
- Private Drive folders with PII — rejected (same as progressive film rules).
- `passportEligible` starts false; flips true only after verification + approval pipeline (Journey R1/R5).
- Barriers and academic risk notes are **not** Lab evidence for share.

---

## 10. Lesson and next experiment

### 10.1 Lesson

- Written in athlete-accessible language.
- Must not claim recruiting outcomes (“this will get me offers”).
- May reference Journey posture: Floor protection learned, Gap closed, or Edge unlocked.

### 10.2 Next experiment

```ts
interface NextExperiment {
  summary: string;
  plannedVariationCatalogKey?: string;
  actionOwner: "athlete" | "coach" | "trainer" | "guardian" | "support_team";
  reviewDate: string;            // ISO date
  blockedByFloorOrGap?: boolean;
  recommendedAction: string;
}
```

If Floor/Gap blocks Edge, `blockedByFloorOrGap = true`, status of current experiment may remain `completed` with lesson “pause Edge until …”, and `nextExperiment` points at the Floor/Gap owner action instead of a new variation.

---

## 11. Variation catalogs (deterministic chips)

Catalogs are product enums for UI later — not engine contracts. Athletes pick chips; free text allowed with the medical-diagnosis ban.

### 11.1 Sport Skill and IQ / Movement

| catalogKey | Summary |
|------------|---------|
| `release_timing` | Change release timing vs press/off coverage |
| `stem_variation` | Alternate stem before break |
| `leverage_swap` | Attack opposite leverage than default |
| `hand_fight_constraint` | Limit hand fight; win with feet |
| `catch_point_depth` | Adjust depth to ball vs DB |

### 11.2 Game Processing

| catalogKey | Summary |
|------------|---------|
| `pre_snap_key` | One new pre-snap key to check |
| `progression_order` | Reorder reads in a known concept |
| `tempo_trigger` | Decide one tempo trigger earlier |
| `film_only_tell` | Film study: identify one opponent tell |

### 11.3 Physical Capacity (Edge only when verified baseline exists)

| catalogKey | Summary |
|------------|---------|
| `accel_first_step` | First-step emphasis in acceleration drills |
| `top_speed_carry` | Carry speed through zone without form break |
| `power_into_cut` | Power expression into COD (non-clinical) |

### 11.4 Opportunity and Identity (recruiting craft)

| catalogKey | Summary |
|------------|---------|
| `film_cut_order` | Reorder highlight beat for dominant strength first |
| `draft_hook_line` | One personalized draft hook tied to verified trait |
| `shortlist_context` | Reframe why a school fits the strength |

Outreach variations never auto-send; Board verification gates still apply.

---

## 12. Cross-system decision emission

When an experiment transitions status, emit a Journey decision record (§4 of [`JOURNEY_RECRUITING_DECISION_RULES.md`](./JOURNEY_RECRUITING_DECISION_RULES.md)):

| Transition | Typical posture | recruitingEffect | Notes |
|------------|-----------------|------------------|-------|
| `planned` → `in_progress` | Edge | `none` or Autopilot bind | Floor must be clear |
| `in_progress` → `completed` + improved + verified | Edge | `identity_narrative` and/or `passport_evidence_candidate` | Proposal only |
| `completed` + inconclusive | Edge/Gap | `none` | Lesson required |
| `completed` + regressed recovery signal | Floor | `workload_guidance` | Not commitment |
| Attempt start while barrier open | Floor | `barrier_investigate` | Block Edge start |
| Outreach-copy experiment after no-reply streak | Gap | `message_review` | Align Journey R6 |

Every emission still returns: whatChanged, evidence, confidence, whyItMatters, recruitingEffect, recommendedAction, actionOwner, reviewDate, visibility.

---

## 13. Collaboration roles

| Role | May do |
|------|--------|
| Athlete | Start/complete experiments; write reasoning/lesson; request coach review |
| Coach | Confirm results; set `claimLevel` toward verified; coach_relevant notes |
| Trainer | Confirm physical/movement results; workload constraints on variations |
| Guardian | View summaries at `athlete_and_guardian` when youth; not rewrite athletic claims |
| Operator | Audit, soft-archive, seed demo fixtures only |

Athlete **cannot** self-mark `verified` or `share_safe_passport`.

---

## 14. Weekly Edge card (future UX language)

When Edge is allowed, Journey surfaces show **one** card:

- Dominant strength (label + claimLevel)  
- This week’s variation  
- Owner + review date  
- Link/citation to evidence when present  
- CTA: “Log result” or “Plan next experiment”

When Edge is blocked, show Floor/Gap reason instead of an empty Lab — reuse progressive one-ask discipline.

---

## 15. Persistence sketch (future — not this pass)

| Option | When |
|--------|------|
| A. Evidence + observation metadata only | Prefer first — no migration |
| B. Additive `athlete_strategy_lab_experiments` | If query/audit needs first-class rows; migration `0016+` style, additive only |

Reuse: `athlete_graph_evidence`, optional `athlete_observations`, `athlete_graph_action_bindings`, `athlete_graph_audit_events`. Do not create a second action system.

Demo seed: demo-athlete-only, never production fiction as live.

---

## 16. Safety and trust

- No medical diagnosis language (same validator posture as Graph observations).
- No outcome guarantees in lessons or CTAs.
- Draft-only outreach creativity.
- Youth: guardian visibility for summaries; share path still gated.
- Investor/public surfaces: Lab raw reasoning stays private unless explicitly approved as share-safe proof.
- Do not present Lab metrics as live if samples are insufficient.

---

## 17. Acceptance criteria (later implementation)

1. Experiment objects always include the eight narrative fields.
2. Edge starts blocked when Floor active or >1 blocking Gap.
3. Completed verified improvements can propose Passport evidence — never auto-approve.
4. Outreach variations remain draft-only and do not change engine contracts.
5. Decision emissions use the shared Journey contract.
6. Tests cover eligibility, claimLevel, passportEligible false-by-default, barrier pause.
7. Football beta workflow checks pass before commit.

---

## 18. Explicit non-goals (this design)

- Building Lab UI or routes in this pass
- Replacing progressive profile or Board next-action engines
- LLM-generated “best variation” ranking as authority
- Folder reorg or rewriting working Graph/Board modules
- Automated coach email asking for Lab verification

---

## 19. Rollback (when implemented later)

1. Feature-flag off Lab writers and Edge cards.
2. Soft-archive in-progress experiments; cancel Autopilot binds created solely for Lab.
3. Leave Passport approvals and Board packages untouched.
4. If dedicated table added, drop only via additive migration rollback plan — do not cascade-delete athletes.

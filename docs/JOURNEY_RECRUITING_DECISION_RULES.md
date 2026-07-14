# Journey ↔ Recruiting Decision Rules

**Status:** Decision engine + `/dashboard/journey` overview implemented — see `src/lib/athlete-journey/*`  
**Phase:** Football beta Phase 7 — Eight-domain Athlete Journey decision layer  
**Authority:** [`FOOTBALL_BETA_DEVELOPMENT_RULES.md`](./FOOTBALL_BETA_DEVELOPMENT_RULES.md), [`SAFETY_AND_TRUST_RULES.md`](./SAFETY_AND_TRUST_RULES.md)  
**Related:** [`ATHLETE_GRAPH_DATA_MODEL.md`](./ATHLETE_GRAPH_DATA_MODEL.md), [`ATHLETE_DATA_VISIBILITY_MATRIX.md`](./ATHLETE_DATA_VISIBILITY_MATRIX.md), [`PROGRESSIVE_PROFILE_RULES.md`](./PROGRESSIVE_PROFILE_RULES.md), [`STRATEGY_CREATIVITY_LAB.md`](./STRATEGY_CREATIVITY_LAB.md)

This document defines the **deterministic decision layer** that connects eight Journey capability domains to Recruiting Board, Passport, progressive profile, Autopilot, and support-team collaboration.

Primary implementation: `decideJourneyRecruitingEffects` / `buildJourneyOverview` in `src/lib/athlete-journey/`.

---

## 1. Design verdict

| Check | Result |
|-------|--------|
| Additive? | **Yes** — pure decision helpers + optional Graph observations / Autopilot bindings later |
| Engine / board contracts change? | **No** — cite session package signals; do not change ranking/matching |
| Auth replacement? | **Not required** for decision rules |
| Migration for this design? | **No** — optional later additive tables for decision audit / Strategy Lab only |
| Public API change? | **No** in this design |
| Fictional live data? | **Forbidden** — insufficient evidence → `insufficient_data` / no side effect |

Phase 7 Journey UI remains **not started**; ecosystem `JourneyLoop` mocks are presentation only and must not be treated as this decision layer.

---

## 2. Current behavior (baseline)

### 2.1 Athlete Graph

| Layer | Behavior today |
|-------|----------------|
| Assembly | `buildAthleteContext` + momentum scores + thin snapshots |
| Progressive | Eight domains, observations, evidence, goals, barriers, trends, enrichment requests, engagement evidence, audit (`0015` + `src/lib/athlete-graph/*`) |
| Observation contract | Optional `confidenceScore`, `interpretation`, `recommendedAction`, `actionOwner`, `reviewAt`, `visibility` |
| Passport gate | Only `share_safe_passport` + `approved` + non-archived (`passport-allowlist`) |
| Barriers | Separate from commitment; metadata `not_commitment_evidence: true` |
| Trends | Pure numeric rollups; `<2` samples → `insufficient_data` (never invent deltas) |

### 2.2 Recruiting Board

| Concern | Behavior today |
|---------|----------------|
| Primary next action | `decideRecruitingNextAction` — exactly one key, fixed priority, draft-only |
| Proof gaps | Engine `missingProof` → `proof_gap` action; progressive `proof_gap_next_action` / `missing_film` triggers |
| Outreach | Human send outside app; templates unlock only after verification gates |
| Target status | Verified / draft-ready / contacted / follow-up / needs-review on session |
| College Fit | Shortlist from safe verified targets — not rewritten by Journey |

### 2.3 Progressive profile

| Concern | Behavior today |
|---------|----------------|
| Decision | Deterministic triggers + one primary ask (`decideProgressiveProfile`) |
| Modules | Athletic / academic / geo / proof / journey context / guardian / coach verify |
| Completion groups | Match, contact, passport, academic, support-team, journey — Strong/Building/Gap language elsewhere |
| Persistence | Session-scoped client state shipped; DB enrichment writers optional follow-up |

### 2.4 Explicit gaps this design closes

1. No cross-system rule table mapping domain signals → recruiting / passport / workload / family actions.
2. No standard **decision record** shared across Journey, Board, Graph, and Autopilot.
3. Floor / Gap / Edge posture undefined for product copy and prioritization.
4. Strategy / creativity experiments undefined (see companion lab doc).

---

## 3. Eight domains and Floor / Gap / Edge

Domain keys match `athlete_graph_domain` / Graph catalog. Display names below are product labels.

| # | Domain key | Display name | Floor (protect) | Gap (limit) | Edge (expand) |
|---|------------|--------------|-----------------|-------------|-----------------|
| 1 | `physical_capacity` | Physical Capacity | Safe load progression; no unverified measurables on share | Size/speed/power that block fit honesty | Verified measurable gains; dominant athletic trait packaging |
| 2 | `movement_quality` | Movement Quality | Non-clinical risk notes stay coach/trainer scoped | Mechanics limiting expression of skill | Efficiency variations that create separation |
| 3 | `game_processing` | Game Processing | Fundamentals of recognition before complexity | Slow / late decisions under game tempo | Anticipation and creative problem-solving on film |
| 4 | `sport_skill_iq` | Sport Skill and IQ | Position craft basics for role honesty | Technique holes that coaches will notice first | Scheme-flexible craft and variation catalog (Lab) |
| 5 | `recovery_availability` | Recovery and Availability | Health, sleep, return-to-train organization | Fatigue / availability that reduces train or film volume | Sustainable high-output weeks without inventing medical claims |
| 6 | `mindset_behavior` | Mindset and Behavior | Communication, habits, accountability | Inconsistency, silence after outreach, avoided review | Competitive behaviors that compound recruiting ops |
| 7 | `academic_life_stability` | Academic and Life Stability | Academics, logistics, youth family path | GPA/transcript/schedule risk | Stable planning that unlocks academic-fit schools |
| 8 | `opportunity_identity` | Opportunity and Identity | Proof honesty, draft-only outreach, consent | Missing film, unverified claims, unclear narrative | Strategy Lab + share-safe proof that tells a true edge story |

### 3.1 Floor / Gap / Edge selection rules (deterministic)

For each weekly review window (default `7d`, extended `28d` for trends):

1. **Floor first.** If any Floor signal is active (§5.1), prioritize Floor decisions over Gap and Edge.
2. **Then Gap.** Select at most **two** Gap domains: highest priority open barrier + highest-impact proof/academic/athletic missing signal (see §6 priority stack).
3. **Then Edge.** Edge is allowed only when Floor is clear **and** Gap count ≤ 1 (or both Gaps are non-blocking enrichment). Edge feeds Strategy & Creativity Lab, not mass outreach volume.
4. Never invent Floor clearance. Missing evidence keeps domain at `unknown` / Building — not Green Floor.

### 3.2 Posture labels for UX (not passport scores)

| Posture | Meaning | Never means |
|---------|---------|-------------|
| Floor focus | Protect health, academics, availability, communication, foundations | Injury diagnosis or “cleared medically” |
| Gap focus | Close 1–2 limiting factors | Guaranteed recruiting outcomes |
| Edge focus | Expand a dominant strength via strategy/creativity | Automatic scholarship leverage |

---

## 4. Cross-system decision record (mandatory contract)

Every cross-system decision **must** return the same shape. Future pure helper (suggested only): `decideJourneyRecruitingEffects(...)`. Implementation is out of scope for this doc.

```ts
type JourneyDecisionVisibility =
  | "athlete_private"
  | "athlete_and_guardian"
  | "support_team"
  | "coach_relevant"
  | "share_safe_passport"
  | "operator_only";

type JourneyDecisionConfidence =
  | "high"      // verified multi-source or repeated trend with samples ≥ threshold
  | "medium"    // single trusted source (coach/trainer) or clear board signal
  | "low"       // self-report only / sparse samples
  | "insufficient_data"; // do not mutate recruiting identity or passport

interface JourneyCrossSystemDecision {
  decisionId: string;           // stable key: ruleId + athleteId + evidenceFingerprint
  ruleId: string;               // from catalog below
  domain: AthleteGraphDomain;   // primary; optional secondaryDomains[]
  posture: "floor" | "gap" | "edge";

  whatChanged: string;          // factual delta, or "no_change" if blocked
  evidence: {
    kind: string;               // observation | trend | board_signal | enrichment | barrier | engagement
    refs: Array<{ entityType: string; entityId: string }>;
    summary: string;            // non-PII
  };
  confidence: JourneyDecisionConfidence;
  whyItMatters: string;         // athlete/parent plain language; no outcome promises
  recruitingEffect: {
    effectKey: RecruitingEffectKey;
    description: string;
    mutatesBoardPackage: false; // always false — board engine outputs untouched
    mayEnqueueProgressiveAsk: boolean;
    mayBindAutopilotAction: boolean;
    mayProposePassportPromotion: boolean; // proposal only; never auto-approve
  };
  recommendedAction: string;
  actionOwner:
    | "athlete"
    | "guardian"
    | "coach"
    | "trainer"
    | "operator"
    | "support_team";
  reviewDate: string;           // ISO date (not datetime theater); compute from policy
  visibility: JourneyDecisionVisibility;
}
```

### 4.1 Field mapping to existing Graph columns

When a decision writes or updates an observation / binding later:

| Decision field | Existing Graph / product field |
|----------------|--------------------------------|
| `evidence` | `athlete_graph_evidence` + polymorphic `source_entity_*` |
| `confidence` | Map high/medium/low → `confidence_score` 0.9 / 0.6 / 0.3; insufficient → null + no write |
| `whyItMatters` / interpretation | `interpretation` |
| `recommendedAction` | `recommended_action` |
| `actionOwner` | `action_owner` (+ optional user id) |
| `reviewDate` | `review_at` (start of day UTC or local product rule) |
| `visibility` | `athlete_data_visibility` — defaults from domain matrix |

### 4.2 Non-effects (hard)

Cross-system decisions must **not**:

- Auto-send email/SMS/recruiting outreach
- Change football-contact-engine ranking or external-engine file/API contracts
- Auto-set `share_safe_passport` or `approval_status = approved`
- Treat barriers as commitment / LOI / pilot evidence
- Invent film, GPA, replies, or engagement stages
- Write medical diagnosis language (same ban as `validate-observation`)
- Expose `athlete_private` / academic barriers onto passport or public lead magnet

---

## 5. Recruiting effect keys

| `effectKey` | Meaning | Typical systems touched |
|-------------|---------|-------------------------|
| `none` | Recorded for audit/Journey only | Graph evidence |
| `proof_action` | Align with Board `proof_gap` / proof checklist | Board next-action language; progressive `recruiting_proof` |
| `enrichment_ask` | Enqueue progressive request (idempotent) | Progressive profile |
| `target_review` | Re-check shortlist / school fit framing | Board target statuses `needs_review` suggestion |
| `message_review` | Re-personalize drafts; do not auto-send | Draft center copy guidance |
| `follow_up_plan` | Schedule human follow-up logging | Board `follow_up_due` alignment |
| `workload_guidance` | Adjust training/recovery Autopilot suggestion | Autopilot binding on `recovery_availability` |
| `academic_support` | Academic + family support actions | Progressive `academic_fit` + guardian participation |
| `passport_evidence_candidate` | Propose promotion path for verified athletic proof | Graph evidence draft → review_events |
| `coach_verify` | Request coach/trainer confirmation | Progressive `coach_verification` |
| `barrier_investigate` | Investigate barrier **before** commitment/engagement interpretation | Barriers + engagement evidence pause |
| `identity_narrative` | Refine opportunity narrative / Lab lesson | `opportunity_identity` goals; Strategy Lab |

`mutatesBoardPackage` remains **false** for all keys. Board package stays engine-owned; Journey only suggests next-action *language* and progressive / Autopilot side effects.

---

## 6. Global evaluation order

When multiple rules fire in one evaluation tick, **emit all eligible decision records** (idempotent by `decisionId`), but **surface** to athlete/parent UI and weekly next-action tone in this order:

1. Youth guardian / share blockers (progressive `minor_saving_or_sharing_profile`)
2. Floor: recovery/health availability, academic risk, communication breakdown
3. Barrier investigate (before any commitment / engagement stage upgrade)
4. Gap: missing full-game film / high `proof_gap`
5. Gap: academic risk when college targets selected
6. Target / message review (consistent outreach, no replies)
7. Coach verification for share or claim promotion
8. Passport evidence candidate (verified speed/measurable improvement)
9. Edge: Strategy Lab next experiment (only if Floor clear)

This order **complements** — does not replace — `decideRecruitingNextAction` priority. If Board still has blocking keys (`incomplete_profile`, `build_*`, `no_safe_targets`, `sources_need_verification`, …), Board blocking wins for the primary CTA; Journey decisions appear as secondary Floor/Gap cards.

---

## 7. Rule catalog (deterministic)

Each rule: `ruleId`, trigger, posture, confidence policy, effects, owners, review policy, visibility default.

### 7.1 Example rules (required by product brief)

#### R1 — `verified_speed_improvement_passport_candidate`

| Field | Rule |
|-------|------|
| Trigger | Numeric observation on speed-related attribute (e.g. `forty_yard_s`) improved vs prior confirmed sample **and** `source` ∈ {`coach`, `trainer`, `imported` with assessment link} **and** trend direction `up` with `sample_count ≥ 2` |
| Posture | Edge (athletic) after Floor clear; else Gap packaging only |
| whatChanged | “Verified speed measurable improved vs prior confirmed sample.” |
| confidence | `high` if coach/trainer + assessment link; else `medium`; self-report alone → **do not fire** (stay enrichment) |
| whyItMatters | “Confirmed athletic evidence can strengthen share-safe proof after review — it does not guarantee offers.” |
| recruitingEffect | `passport_evidence_candidate` + `mayProposePassportPromotion: true` |
| recommendedAction | Create/update Graph evidence (`kind=metric`), draft Passport proof candidate, request approval |
| actionOwner | `trainer` or `coach` (athlete may request review) |
| reviewDate | +14 days if pending approval; else next assessment window |
| visibility | Evidence starts `support_team` or `coach_relevant`; promotion to `share_safe_passport` only via approval gate |

#### R2 — `missing_full_game_film_recruiting_action`

| Field | Rule |
|-------|------|
| Trigger | `film_status` ∈ {`no_film`, unset} **or** Board high-priority missing proof matching film **or** progressive `missing_film` / `proof_gap_next_action` |
| Posture | Gap (`opportunity_identity`) |
| whatChanged | “Full-game (or agreed film standard) still missing for credible outreach.” |
| confidence | `high` when Board `missingProof` lists film; `medium` from film_status alone |
| whyItMatters | “Coaches evaluate game film. Drafts that claim film-ready without a public link overstate readiness.” |
| recruitingEffect | `proof_action` + `enrichment_ask` (`recruiting_proof`) |
| recommendedAction | Align with Board `proof_gap` CTA; capture film status + optional public URL |
| actionOwner | `athlete` (guardian assist; coach may confirm later) |
| reviewDate | +3 days while open (`r3d` progressive policy) |
| visibility | `support_team` (URL never auto-promoted) |

#### R3 — `recovery_decline_workload_not_commitment`

| Field | Rule |
|-------|------|
| Trigger | `recovery_availability` trend `down` over `28d` **or** session availability note worsens with evidence — never invent |
| Posture | Floor |
| whatChanged | “Recovery/availability signals declined; workload guidance should adjust.” |
| confidence | Per trend `sample_count`; else `insufficient_data` → **no_change** |
| whyItMatters | “Protecting availability keeps training and film work sustainable. This is not a recruiting commitment change.” |
| recruitingEffect | `workload_guidance` only — **explicitly not** commitment / engagement stage upgrade or downgrade |
| recommendedAction | Bind Autopilot recovery/load action; optional progressive `journey_context` ask |
| actionOwner | `trainer` primary; `athlete` secondary |
| reviewDate | +7 days |
| visibility | `support_team` (non-clinical language only) |
| Hard ban | Do not write pilot commitment, LOI, or GTM commitment entities from this rule |

#### R4 — `academic_risk_family_support`

| Field | Rule |
|-------|------|
| Trigger | College-bound `desiredLevels` **and** (`gpa_band` risk ordinal **or** open academic barrier **or** transcript pending with outreach school selected) |
| Posture | Floor when barrier `open`; else Gap |
| whatChanged | “Academic readiness risk affects honest school conversations.” |
| confidence | `medium`+ when observation/barrier present; skip+season_skip → different soft ask, not this Floor rule |
| whyItMatters | “Academic and family support actions keep recruiting talk honest for selective programs.” |
| recruitingEffect | `academic_support` + `enrichment_ask` (`academic_fit`, `guardian_participation` for minors) |
| recommendedAction | GPA band or transcript status; guardian discussion sheet when youth |
| actionOwner | `guardian` preferred for minors; else `athlete` + `support_team` |
| reviewDate | +7 days or on `school_selected_for_outreach` |
| visibility | `athlete_and_guardian` (barriers never default to passport) |

#### R5 — `coach_verification_updates_passport_evidence`

| Field | Rule |
|-------|------|
| Trigger | Progressive `coach_verification_needed` **or** share promotion requested for measurables/film **and** coach/trainer writes `coach_relevant` confirmation |
| Posture | Gap → Edge packaging when confirmation lands |
| whatChanged | “Coach/trainer verified athletic claim; Passport evidence candidate may be updated.” |
| confidence | `high` for coach/trainer source; athlete self “verified” **rejected** |
| whyItMatters | “Coach-relevant confirmation separates self-report from shareable proof — not a scholarship endorsement.” |
| recruitingEffect | `coach_verify` then `passport_evidence_candidate` |
| recommendedAction | Update evidence approval path; keep drafts draft-only |
| actionOwner | `coach` / `trainer` |
| reviewDate | +14 days if still pending; else on next share attempt |
| visibility | `coach_relevant` → promote only with approval to `share_safe_passport` |

#### R6 — `outreach_no_reply_target_message_review`

| Field | Rule |
|-------|------|
| Trigger | ≥ N targets with `contactedManually` (human-logged) **and** no positive reply signal logged for window W (default N=3, W=14d) **and** not already in active barrier investigate |
| Posture | Gap (`opportunity_identity` + `mindset_behavior` communication) |
| whatChanged | “Consistent outreach with no replies — review targets and message quality.” |
| confidence | `medium` (status logging only; never invent coach silence metrics) |
| whyItMatters | “No-reply streaks often mean proof, fit list, or message mismatch — not a final verdict on the athlete.” |
| recruitingEffect | `target_review` + `message_review` (+ optional `proof_action` if film still weak) |
| recommendedAction | Open College Fit shortlist + draft personalization checklist; do not auto-send follow-ups |
| actionOwner | `athlete` with `coach`/`guardian` review when appropriate |
| reviewDate | +7 days |
| visibility | `support_team` |
| Align | May elevate Board `follow_up_due` / `continue_outreach_wave` tone; does not unlock automated send |

#### R7 — `barrier_before_commitment_interpretation`

| Field | Rule |
|-------|------|
| Trigger | Any `athlete_domain_barriers` with `status = open` (or mitigating) that touches `academic_life_stability`, `recovery_availability`, geo logistics, or communication — **when** a surface would otherwise interpret engagement stage / “commitment readiness” / GTM commitment language |
| Posture | Floor |
| whatChanged | “Open barrier must be investigated before commitment or engagement interpretation.” |
| confidence | `high` if barrier row exists; else rule does not fire |
| whyItMatters | “Barriers explain pauses. Treating them as commitment evidence creates false pipeline stories.” |
| recruitingEffect | `barrier_investigate`; block `engagement` stage upgrades that imply commitment |
| recommendedAction | Resolve/mitigate barrier with owner; keep `not_commitment_evidence` |
| actionOwner | By barrier domain (guardian for academic; trainer for recovery; athlete+guardian for geo) |
| reviewDate | While `open` — re-evaluate every 7 days |
| visibility | Prefer `athlete_and_guardian` for academic/mindset; never passport |

### 7.2 Additional core rules (extend catalog without UI)

| ruleId | Trigger (summary) | Effect |
|--------|-------------------|--------|
| `R8_floor_communication_silence` | Parent/coach review overdue + youth path | `academic_support` / guardian ask |
| `R9_movement_quality_coach_note` | New coach movement note | `coach_relevant` observation; optional Autopilot drill bind |
| `R10_game_processing_film_clip` | Lab or film note on processing | May feed Edge Lab; not passport alone |
| `R11_skill_iq_position_change` | Board position changed | Progressive `new_position` / athletic_fit |
| `R12_identity_proof_package_ready` | Self/coach checklist true + gates clear | `passport_evidence_candidate` proposal only |
| `R13_insufficient_trend_no_effect` | Trend `insufficient_data` | `effectKey=none`, whatChanged=`no_change` |

---

## 8. Domain × system effect matrix

| Domain | Recruiting Board | Progressive | Passport | Autopilot | Strategy Lab |
|--------|------------------|-------------|----------|-----------|--------------|
| Physical Capacity | Measurable honesty in drafts | `athletic_fit` | Share only if verified+approved | Strength/speed plan binds | Dominant trait experiments |
| Movement Quality | Avoid injury-claim copy | Coach notes | Rare; coach_relevant first | Mechanics drills | Variation under fatigue rules |
| Game Processing | Film framing language | Journey context | Clip evidence gated | Film study actions | Decision-variation experiments |
| Sport Skill and IQ | Position craft for fit notes | Athletic fit | Coach-verified craft only | Skill blocks | Core Lab domain |
| Recovery and Availability | Slow outreach volume if Floor | Journey context | **No** medical share | Workload guidance | Pause Edge until Floor clear |
| Mindset and Behavior | Follow-up / review habits | Journey + guardian | No private notes | Habit actions | Reflection in Lab “lesson” |
| Academic and Life Stability | Gate selective outreach honesty | Academic + guardian | Never raw GPA barriers | Academic Autopilot if exists | Not Lab primary |
| Opportunity and Identity | Primary next-action alignment | Proof + geo | Share-safe narrative | Outreach prep actions | Narrative + competitive context |

---

## 9. Confidence policy (shared)

| Source mix | Max confidence |
|------------|----------------|
| Self-report only | `low` (enrichment OK; passport proposal **blocked**) |
| Guardian-confirmed academic | `medium` (academic paths only) |
| Coach/trainer observation | `medium` → `high` with linked assessment/evidence |
| Repeated trend ≥2 numeric samples + non-`insufficient_data` | `medium`/`high` per source |
| Board engine proof/missingProof string | `high` for proof_action triggers only |
| Missing / stale / malformed | `insufficient_data` → no recruiting identity mutation |

Stale rule: if `observed_at` older than domain freshness window (physical/recovery 28d; academics season; film 90d unless status updated), confidence caps at `low` and reviewDate forces re-check.

---

## 10. Action owner defaults

| Domain / rule class | Default owner | Escalation |
|---------------------|---------------|------------|
| Recovery Floor | `trainer` | operator if no trainer link |
| Academic Floor | `guardian` (youth) / `athlete` | support_team |
| Film Gap | `athlete` | coach verify after link exists |
| Passport promotion | `operator` or coach via review_events | never athlete self-approve share_safe |
| Target/message review | `athlete` | coach/guardian for minors |
| Barrier investigate | Domain owner above | operator audit |

---

## 11. Review-date policies

| Policy id | Offset | Used by |
|-----------|--------|---------|
| `rd3` | +3 days | Film gaps |
| `rd7` | +7 days | Floor recovery, academic, barrier open, no-reply review |
| `rd14` | +14 days | Coach verify, passport candidates |
| `rd28` | +28 days | Soft Edge experiments, habit checks |
| `on_barrier_open` | Each evaluation while open | R7 |
| `before_share` | Every share escalation | Youth guardian |

---

## 12. Visibility defaults (decision writes)

Reuse [`ATHLETE_DATA_VISIBILITY_MATRIX.md`](./ATHLETE_DATA_VISIBILITY_MATRIX.md):

| Decision class | Default visibility |
|----------------|--------------------|
| Recovery / workload | `support_team` |
| Academic / family | `athlete_and_guardian` |
| Coach verify / movement / skill | `coach_relevant` |
| Recruiting proof gaps | `support_team` |
| Passport candidates | start non-share; end `share_safe_passport` only after approval |
| Barriers | never passport; often `athlete_and_guardian` |
| Operator diagnostics | `operator_only` |

---

## 13. Weekly next-action composition

Recommended athlete/parent **weekly story** (product language only):

1. **Floor line** — one sentence if any Floor decision active; else “Foundations stable enough to work Gap/Edge.”
2. **Gap line** — one or two limiting factors with owners and review dates.
3. **Edge line** — optional; only if Lab experiment active (see [`STRATEGY_CREATIVITY_LAB.md`](./STRATEGY_CREATIVITY_LAB.md)).
4. **Primary CTA** — still from `decideRecruitingNextAction` when Board-blocking; else highest Journey decision’s recommendedAction.

Do not show eight domain essay forms on the Recruiting Board (progressive UX already reserves that for Phase 7 Journey surfaces).

---

## 14. Extension points (future implementation — not this pass)

| Concern | Nearest safe extension |
|---------|------------------------|
| Pure decision engine | New `src/lib/athlete-journey/decide-cross-system.ts` (deterministic; vitest tables) |
| Inputs | Graph progressive reads + Board client package signals + progressive state — **read-only** adapters |
| Side effects | Bind `autopilot_actions` via `athlete_graph_action_bindings`; enqueue enrichment via existing progressive helpers; Passport via existing review/approval |
| Persistence of decisions | Optional additive `athlete_journey_decisions` later — or store as Graph evidence `kind=other` + metadata until then |
| UI | Additive Journey route/components; do not rewrite Board or ecosystem wholesale |
| Migration | None required for rules design; additive only if durable decision log is authorized later |

### 14.1 Public contract?

No change. Passport share and Board build APIs stay as today.

### 14.2 Stop conditions

Stop implementation later if: engine contracts would need edits; barriers would be misused as GTM commitments; auth must be replaced to enforce visibility; production migrate of Graph is still unsafe for the environment.

---

## 15. Acceptance criteria (later phase)

1. Every fired rule returns the full §4 contract.
2. R1–R7 behave per tables; R3 never touches commitment entities.
3. R7 blocks engagement/commitment interpretation while barriers open.
4. Passport proposals require allowlist + approval; barriers excluded.
5. Board primary CTA still comes from existing next-action when blocking.
6. Typecheck, lint, targeted tests, build, smoke — per football beta workflow — before commit.

---

## 16. Explicit non-goals (this design)

- Journey UI implementation
- New state-management framework
- Engine ranking/matching or external-engine contract changes
- Automated outreach
- Medical/clinical advice
- Fictional engagement metrics or outcome guarantees
- Folder cleanliness reorg or rewriting working Board/Graph modules

---

## 17. Rollback (when implemented later)

1. Feature-flag off Journey decision side effects.
2. Stop enqueue of journey-triggered enrichment / Autopilot binds.
3. Soft-archive journey decision rows / evidence with `metadata.journey_rule`.
4. Leave Recruiting Board and progressive engines intact.
5. Graph progressive rollback only via [`ATHLETE_GRAPH_ROLLBACK.md`](./ATHLETE_GRAPH_ROLLBACK.md) if rolling back entire layer.

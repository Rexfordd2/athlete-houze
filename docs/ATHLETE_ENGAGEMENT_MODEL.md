# Athlete Engagement Model

**Status:** Design only — **not implemented**  
**Phase:** Football beta Phase 9 — Evidence-based engagement stages  
**Related:** [`JOURNEY_RECRUITING_DECISION_RULES.md`](./JOURNEY_RECRUITING_DECISION_RULES.md), [`STAKEHOLDER_CHECKIN_RULES.md`](./STAKEHOLDER_CHECKIN_RULES.md), [`SUPPORT_TEAM_PERMISSIONS.md`](./SUPPORT_TEAM_PERMISSIONS.md), [`ATHLETE_GRAPH_DATA_MODEL.md`](./ATHLETE_GRAPH_DATA_MODEL.md), [`SAFETY_AND_TRUST_RULES.md`](./SAFETY_AND_TRUST_RULES.md)  
**Authority:** [`FOOTBALL_BETA_DEVELOPMENT_RULES.md`](./FOOTBALL_BETA_DEVELOPMENT_RULES.md)  
**Companion:** [`ATHLETE_ENGAGEMENT_TEST_CASES.md`](./ATHLETE_ENGAGEMENT_TEST_CASES.md)

Defines how Athlete Houze interprets **process engagement** without a vague Commitment Score, and without confusing desire, capacity, barriers, talent, or recruiting outcomes with demonstrated work.

---

## 1. Why this exists

Existing systems already separate blockers from pipeline stories:

| Layer | Current behavior | Relevance |
|-------|------------------|-----------|
| Barriers | `athlete_domain_barriers` with `metadata.not_commitment_evidence: true` | Barriers explain pauses; they are not engagement proof |
| Journey R7 | `barrier_before_commitment_interpretation` | Open Floor barriers pause engagement/commitment *interpretation* |
| Journey R3 | `recovery_decline_workload_not_commitment` | Recovery load guidance never upgrades/downgrades engagement stage |
| Autopilot | Action complete → domain records + momentum snapshot | Action completion is allowed engagement evidence input |
| Support team | Role check-ins (athlete / parent / coach / trainer) | Check-in consistency and honest reporting are allowed inputs |
| Graph design | `athlete_engagement_evidence` (Phase 9-ready) | Stores evidentiary *events*, not fictional live counters |
| Check-in rules | Explicit ban on fictional “engagement score” from check-in counts | Stages must remain evidence-windows, not a score |

Phase 9 is **not started**. This document is the product contract for additive implementation later. It does **not** authorize schema/UI changes by itself.

---

## 2. Design principles

1. **No Commitment Score.** Do not compute, display, or store a single 0–100 (or letter) composite labeled commitment, hustle, buy-in, or grit.
2. **Five separate planes.** Desire, Capacity, Barriers, Demonstrated behavior, and Engagement stage are distinct. Never collapse them into one number.
3. **Stage follows behavior.** Stage is derived from allowed demonstrated-behavior evidence over minimum windows — not from talent, offers, income, or access.
4. **Barriers first.** Open relevant barriers pause stage *upgrades* and require investigation before negative engagement interpretation (aligns with Journey R7).
5. **Temporary + explainable.** Every stage surface must show the evidence that supports it and when it was last recomputed.
6. **Dignity + access.** Stage language cannot shame the athlete and cannot restrict basic product access (dashboard, Journey, board, support team, enrichment).
7. **Auditable overrides.** Manual stage reviews/overrides leave an audit trail.

---

## 3. The five planes (separation contract)

```text
Desire          → what the athlete wants
Capacity        → what they can sustain right now
Barriers        → what is blocking progress (support problem)
Demonstrated    → what they actually did (allowed evidence only)
Engagement stage→ temporary label derived from Demonstrated (+ barrier gates)
```

### 3.1 Desire

**Definition:** Stated pathway intent and preference (levels, timelines, positions, family goals).

**Sources (existing / additive):** Recruiting Board intake `desiredLevels`, Journey `opportunity_identity` goals, enrichment answers about intent — not offers received.

**Rules:**

- Desire may be strong while stage is `Exploring`.
- Desire never alone upgrades stage.
- Low Desire is not a stage penalty; it is a planning input (“clarify goals”).

**Anti-patterns:** Treating “D1 stated” as Committed; treating quiet Desire as low engagement.

### 3.2 Capacity

**Definition:** Sustainable ability to take on work right now (recovery/load, academic bandwidth, schedule, training availability).

**Sources:** `recovery_availability` trends/observations, academic stability signals, support-team trainer readiness notes, Autopilot workload guidance.

**Rules:**

- Capacity informs *recommended load and next-action pacing* (Journey R3 pattern).
- Capacity changes **never** auto-upgrade or auto-downgrade Engagement stage.
- Reduced Capacity + honest reporting remains allowed positive evidence of honesty; it is not stage failure.

**Anti-patterns:** Labeling injured or overloaded athletes as “not engaged”; converting recovery decline into “commitment drop.”

### 3.3 Barriers

**Definition:** Explicit domain blockers (`open` / `mitigating` / `resolved` / `accepted` / `archived`) — logistics, academic holds, communication gaps, recovery organization, geo/practical constraints, etc.

**Sources:** `athlete_domain_barriers`, support-team check-in fields (`barrier`, `logisticalBarrier`), progressive `suspected_barrier` enrichment.

**Hard rule (inherits Graph + Journey):**

- Barriers carry `not_commitment_evidence: true` (or equivalent).
- Barriers are support/investigation problems, **not** engagement stage evidence.
- While relevant Floor barriers are `open` or `mitigating`, **do not upgrade** Engagement stage, and **do not interpret missed actions as stage demotion** until investigated (Journey R7).

Relevant Floor domains for gate (same spirit as R7):

- `academic_life_stability`
- `recovery_availability`
- geo / logistics barriers tagged as Floor
- communication breakdown barriers that explain silence

**Anti-patterns:** “Parent work schedule = Low Commitment”; “No ride to camp = not Engaged.”

### 3.4 Demonstrated behavior

**Definition:** Observable process actions inside Athlete Houze (and verified support-team confirmations) drawn only from the **allowed evidence** list below.

This is the **only** plane that feeds stage derivation.

### 3.5 Engagement stage

**Definition:** A temporary, evidence-backed label answering: *Over the required windows, how is this athlete showing process engagement?*

Stages are **not** talent tiers, recruiting outcomes, Desire strength, Capacity health, or Barrier severity.

---

## 4. Allowed evidence (canonical taxonomy)

Only these evidence kinds may contribute to Demonstrated behavior and stage derivation. Each event should map to Graph `athlete_engagement_evidence` / `athlete_graph_evidence` with `kind = engagement` (or a linked action/check-in ref).

| Evidence key | Meaning | Typical sources today |
|--------------|---------|------------------------|
| `action_completion` | Assigned Autopilot / Journey / Board next-action marked complete with valid completion payload | `autopilot_actions` complete flow; action bindings |
| `check_in_consistency` | Role-appropriate check-ins completed on cadence when a request is open (not spam check-ins) | Support-team check-in submit; Journey review policies |
| `timely_communication` | Responds to in-product prompts / reviews within the review policy window | Enrichment complete; review acknowledgments; check-in due windows |
| `proof_submission` | Submits film/proof/assets or enrichment evidence refs for review | Proof gap flows; progressive complete; Passport candidates (submission, not approval) |
| `follow_up_completion` | Completes human-logged follow-up steps after prior outreach or review asks | Board follow-up due; Journey target/message review actions |
| `response_to_feedback` | Adjusts plan or completes actions after coach/trainer/operator feedback | Coach verify follow-through; trainer next-focus actions |
| `self_initiated_work` | Starts an eligible next action / Lab experiment / enrichment **without** operator push after a prior completed cycle | Strategy Lab start; athlete-created Autopilot from plan; unsolicited proof update |
| `honest_reporting` | Reports barriers, skips, load limits, or incomplete work truthfully rather than fabricating completion | Check-in barrier/challenge fields; incomplete-with-reason patterns |
| `deadline_ownership` | Meets agreed internal deadlines or renegotiates *before* due (owner updates due date with reason) | Enrichment `due_at`; Journey `reviewAt`; check-in request due |
| `adjustment_after_setbacks` | After a missed window or open barrier, completes a remediation action in the recovery window | Post-miss catch-up; barrier mitigation action bind; “reset week” completion |

### 4.1 Evidence quality rules

1. **Minimum windows** — a single event never defines a stage (see §6).
2. **Attributable** — every event has `observed_at`, actor/source, and optional entity refs (`autopilot_action`, `support_check_in`, observation, etc.).
3. **Visibility-safe** — engagement facts use existing visibility filters; recruiter/passport surfaces never receive private barrier detail as “low engagement.”
4. **No invented counts** — if data is missing, stage stays at last durable stage or `Exploring` / insufficient evidence; never fabricate streaks.
5. **Honest miss ≠ demotion** — truthful incomplete + barrier/help fields count as `honest_reporting`, and open barriers trigger investigate-first (not stage drop).

---

## 5. Excluded evidence (hard ban)

These signals may appear elsewhere in the product (Recruiting Board, Graph athletics, family logistics) but **must never** feed Engagement stage:

| Excluded signal | Why excluded |
|-----------------|--------------|
| Offers / interest / replies from coaches | Outcome / market, not process engagement |
| Talent, measurables, film quality grades | Athletic evaluation, not process |
| Social following / NIL reach | Marketing vanity; banned as engagement |
| Family income | Access inequity + privacy |
| Paid training / private coaches | Access inequity |
| Transportation access | Barrier / Capacity, not behavior |
| Injury / medical status | Capacity / clinical risk; never “commitment” |
| Parent availability | Barrier / support logistics |
| Expensive camp attendance | Access inequity |

Also excluded (already banned by adjacent docs):

- Fictional live engagement counters
- LOI / GTM “commitment” entity language derived from recovery or barriers
- Automated email/SMS response rates as engagement (no auto-outreach)

---

## 6. Engagement stages

Ordered from early process to ownership. Labels are **supportive process states**, not rankings for coaches.

| Stage key | Label | Intent (athlete-facing sense) |
|-----------|-------|--------------------------------|
| `exploring` | Exploring | Learning the system; light demonstrated work |
| `activated` | Activated | Started showing up on assigned work |
| `engaged` | Engaged | Consistent process over windows |
| `committed` | Committed | Sustained ownership of deadlines + follow-through (**process** commitment — not recruiting LOI) |
| `self_directed` | Self-Directed | Initiates and adjusts work with minimal prompting |

### 6.1 Athlete-facing copy (non-shaming)

| Stage | Preferred copy | Forbidden framing |
|-------|----------------|-------------------|
| Exploring | “You’re getting oriented — next small win is enough.” | “Inactive,” “not serious,” “low buy-in” |
| Activated | “You’re in motion — consistency will unlock clarity.” | “Barely trying” |
| Engaged | “Your process is consistent — keep the cadence.” | Leaderboard shaming vs peers |
| Committed | “You’re owning deadlines and follow-through.” | Implying scholarship commitment |
| Self-Directed | “You’re running your plan with strong ownership.” | Elite / exclusivity framing |

Product language: “engagement stage,” “process stage,” “how your work shows up.” Never “Commitment Score,” “loyalty,” or “athlete grade.”

### 6.2 Default / insufficient evidence

- New athletes start at **`Exploring`** (not blank shaming).
- If allowed evidence is below minimum windows → remain Exploring or keep prior stage; show “needs more evidence” — not a demotion.

---

## 7. Minimum evidence windows

Stages use **rolling windows** and **minimum distinct events**. Windows are process time, not game seasons.

| Parameter | Default | Notes |
|-----------|---------|-------|
| Short window | 7 days | Activation / early consistency |
| Medium window | 28 days | Engaged / Committed thresholds |
| Long window | 56 days | Self-Directed durability |
| Recompute cadence | On qualifying event + daily batch (when implemented) | Always show `as_of` |
| Distinct-event rule | Same action/check-in id counted once | No farming duplicates |

### 7.1 Stage entry thresholds (minimums)

Thresholds are **gates**; meeting them qualifies for consideration, not auto-display if barrier gate blocks upgrade.

| Target stage | Minimum window | Minimum demonstrated pattern |
|--------------|----------------|------------------------------|
| Exploring | — | Default; or &lt; Activated thresholds |
| Activated | 7d | ≥ **2** allowed events spanning ≥ **2 calendar days**, including ≥ **1** `action_completion` **or** completed relevant check-in |
| Engaged | 28d | ≥ **4** allowed events across ≥ **3** distinct weeks; includes action completion **and** check-in consistency **or** timely communication |
| Committed | 28d | Engaged pattern **plus** ≥ **2** of: `deadline_ownership`, `follow_up_completion`, `response_to_feedback`, `proof_submission` |
| Self-Directed | 56d | Committed durability **plus** ≥ **2** `self_initiated_work` **and** ≥ **1** `adjustment_after_setbacks` (or no setback requiring adjustment in window with continued self-initiation) |

Exact counts are product defaults; implementation may tune with feature flag **without** introducing a score UI.

### 7.2 No single-miss stage drop

| Rule | Detail |
|------|--------|
| One missed action | Never alone causes stage demotion |
| One overdue check-in | Surfaces Floor/Gap + support prompt; does not demote |
| Demotion hysteresis | To step down one stage, require **two consecutive short windows** (or **14 days**) of pattern failure *after* barrier investigation clears, **or** an audited manual review |
| Soft stall | Prefer “pattern interrupted — support next” over silent downgrade |

Aligns with Journey “barriers investigated first” and dignity rules.

---

## 8. Barrier gate (investigate first)

Before any stage **upgrade** or any **negative engagement interpretation**:

1. Load open/mitigating Floor-relevant barriers.
2. If present → emit/continue Journey-style `barrier_investigate`; keep stage label; annotate `stage_reason = barrier_pause`.
3. Capacity-only decline (recovery trend down) → workload guidance only; **no** stage change (R3).
4. After barrier mitigation/resolve → recompute from Demonstrated windows only.

Barriers never reduce stage by themselves.

---

## 9. Stage presentation contract

Every surface that shows stage must include:

| Field | Requirement |
|-------|-------------|
| `stage_key` / label | One of the five stages |
| `as_of` | Timestamp of evaluation |
| `supporting_evidence[]` | 2–5 human titles of allowed events (links/refs) |
| `window_summary` | e.g. “Based on last 28 days of process evidence” |
| `temporary` | Explicit: stage can change as evidence accumulates |
| `barrier_note` | If gate active: “Support barrier open — stage on pause for upgrades” |
| `not_a_score` | UI/docs must not present a numeric commitment score |

### 9.1 Access rule

Engagement stage **must not** restrict:

- Login / dashboard
- Recruiting Board basics
- Journey overview
- Support-team collaboration
- Progressive enrichment asks
- Draft-only outreach tools
- Passport viewing of approved cards

Stage may optionally **prioritize** coaching prompts (e.g. explore vs deepen cadence) but never lock core features.

### 9.2 Audience rules

| Audience | What they see |
|----------|---------------|
| Athlete | Supportive stage + evidence + next process action |
| Guardian | Same + logistics help framing; never shaming score |
| Coach / trainer | Process stage relevant to athletic domains only; no family income/injury as engagement |
| Operator | Full evidence refs + manual review controls + audit |
| Recruiter / public | **Do not** publish Engagement stage by default; if ever shared, only athlete-approved process synopsis without private barriers |

---

## 10. Manual review (auditable)

Operators may:

- Confirm evidence quality (include/exclude an event with reason)
- Override displayed stage temporarily
- Clear a false demotion after barrier investigation
- Request additional check-in (does not auto-send email)

### 10.1 Audit requirements

Every manual review writes an immutable audit event (Graph audit / support-team audit pattern) with:

| Field | Required |
|-------|----------|
| Actor (user or operator label) | yes |
| Athlete id | yes |
| Action (`engagement_manual_review`, `stage_override`, `evidence_exclude`, …) | yes |
| Before / after stage (if changed) | yes |
| Reason code + free-text summary | yes |
| Evidence ids touched | yes when applicable |
| Timestamp | yes |

Overrides:

- Expire by default after **28 days** unless renewed with new audit.
- Always visible to athlete as “Operator review applied” (no secret grading).
- Cannot permanently lock stage without recurring audit renewals.

### 10.2 Forbidden operator actions

- Inventing offers/talent as engagement evidence
- Using excluded signals to justify override
- Changing stage to coerce paid products or camps
- Removing audit history

---

## 11. Mapping to existing systems (nearest safe extension)

| Concern | Nearest extension point | Notes |
|---------|-------------------------|-------|
| Evidence storage | `athlete_engagement_evidence` + `athlete_graph_evidence` (`kind=engagement`) | Stage keys as *event* keys today; later add derived `athlete_engagement_stage` projection if needed |
| Barrier gate | Journey `barrier_before_commitment_interpretation` | Expand language to engagement stage pause without Commitment Score |
| Actions | Autopilot complete + graph action bindings | Emit `action_completion` engagement evidence on complete |
| Check-ins | Support-team submit + check-in requests | Emit `check_in_consistency` / `honest_reporting` |
| Capacity | Journey R3 workload guidance | Keep stage untouched |
| Weekly CTA | `decideRecruitingNextAction` remains primary when Board-blocking | Stage never replaces Board CTA |

**Non-goals for first implementation:** replacing Momentum scores, GTM commitment entities, Passport gates, auth, or contact-engine contracts.

---

## 12. Derivation sketch (deterministic, future pure helper)

Pseudocode contract for a future `deriveEngagementStage(input) → result`:

```text
input: desire*, capacity*, barriers, evidenceEvents[], now, optionalManualOverride
* desire/capacity included for surfaces only — not stage math

1. If manual override active and not expired → return override + audit ref
2. Filter evidenceEvents to allowed taxonomy; drop excluded; dedupe by source id
3. If Floor-relevant barriers open/mitigating:
     stage = previousOrExploring
     upgrade_blocked = true
     skip demotion interpretation
4. Else compute window counts for 7d / 28d / 56d
5. Choose highest stage whose thresholds are fully met
6. Apply hysteresis: demotions only if demotion rule satisfied
7. Attach supporting_evidence titles (top evidence by recency × relevance)
8. Return stage with as_of, windows, barrier_note, temporary=true
```

No weighted Commitment Score accumulates behind the stage.

---

## 13. Safety & trust alignment

- No outcome guarantees (“Committed stage means you’ll get recruited”).
- “Committed” means **process ownership**, never LOI/scholarship commitment.
- No medical advice from Capacity or injury signals.
- Private barriers stay out of recruiter stage narratives.
- Demo fixtures must be labeled demo; no fictional live engagement metrics (`SAFETY_AND_TRUST_RULES.md`).

---

## 14. Explicit non-goals

- Building or displaying a Commitment Score / hustle index
- Using offers, talent, income, camps, transport, injury, or parent availability as stage evidence
- Auto email/SMS engagement scoring
- Restricting basic app access by stage
- Shaming empty states or peer comparisons
- Replacing Recruiting Board next-action ownership
- Silent API/schema breaks

---

## 15. Rollback (when later implemented)

1. Feature-flag off stage surfaces.
2. Stop writing engagement evidence events / derived stage projection.
3. Soft-archive engagement rows; leave barriers, check-ins, actions intact.
4. Revert docs flag to “design only” if product reverts.

---

## 16. Acceptance criteria (for later implementation phase)

1. Five planes remain separately queryable/displayable; no Commitment Score field.
2. Allowed/excluded lists enforced in derivation helper tests.
3. Minimum windows + no single-miss demotion verified by test cases.
4. Barrier gate blocks upgrades and demotion interpretation.
5. Stage UI shows supporting evidence + temporary language.
6. Basic access unrestricted by stage.
7. Manual overrides fully audited with expiry.
8. Typecheck, lint, targeted tests, build, smoke — per football beta workflow — before commit.

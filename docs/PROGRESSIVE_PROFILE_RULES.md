# Progressive Profile Rules

**Status:** Phase 5 engine + UX wiring implemented — see `src/lib/progressive-profile/*` and board panel  
**Phase:** Football beta Phase 5 — Progressive profile enrichment  
**Authority:** [`FOOTBALL_BETA_DEVELOPMENT_RULES.md`](./FOOTBALL_BETA_DEVELOPMENT_RULES.md), [`SAFETY_AND_TRUST_RULES.md`](./SAFETY_AND_TRUST_RULES.md)  
**Related:** [`ATHLETE_GRAPH_DATA_MODEL.md`](./ATHLETE_GRAPH_DATA_MODEL.md), [`ATHLETE_DATA_VISIBILITY_MATRIX.md`](./ATHLETE_DATA_VISIBILITY_MATRIX.md), [`PROGRESSIVE_PROFILE_UX.md`](./PROGRESSIVE_PROFILE_UX.md)  
**Execution context:** Phase 4 schema + data-access complete. Phase 5 deterministic decision + client persistence + soft intake extras shipped; DB enrichment request writers still optional follow-up.

---

## 1. Design verdict

Progressive enrichment can be implemented **deterministically and additively**:

| Constraint | Stance |
|------------|--------|
| Initial recruiting intake | Keep ~**60–90 seconds**; do not expand into a second long form |
| Engine / board contracts | Untouched — intake payload shape for `POST /api/recruiting-board/build` stays compatible |
| Athlete Graph storage | Reuse `athlete_profile_enrichment_requests`, observations, barriers, goals, stakeholder links |
| Auth | Do not replace auth; design for role-aware requests when links exist |
| Fictional completeness | Never invent film, GPA, coach, or passport readiness as live |

This document defines **rules and deterministic decision tables**. UX copy and surfaces live in [`PROGRESSIVE_PROFILE_UX.md`](./PROGRESSIVE_PROFILE_UX.md).

---

## 2. Current behavior (baseline)

### 2.1 Recruiting Board intake (authoritative path)

Source: `src/lib/recruiting-board/intake-schema.ts`, `intake-wizard.ts`, `RecruitingIntakeForm.tsx`.

| Today | Behavior |
|-------|----------|
| Wizard | 5 steps; required vs optional per schema |
| Required | `footballType`, `position`, `gradYear`, `currentLevel`, `desiredLevels` (≥1), `statesRegions` (≥1), `countryPreference`, `urgency` |
| Optional | `athleteNameOptional`, `radiusMiles`, `academicGpaOptional`, `filmLinkOptional`, `profileLinkOptional`, `notes` |
| Explicitly blocked | Phone, parent contact, address, DOB / guardian text in free fields |
| Time target | Private-pilot conversion treats intake as short; this design **locks 60–90s** as the product rule |

### 2.2 Related non-board concepts (reuse, do not fork)

| Concept | Where it lives today | Progressive stance |
|---------|----------------------|--------------------|
| Primary goal | Demo value loop `DemoAthleteInput.primaryGoal` | Map to intake intent + domain goals; do not require a third form |
| Film status enum | Demo `currentFilmStatus` (`no-film` → `full-game-ready`) | Prefer status over raw URL when enriching; URL remains optional proof |
| GPA number | Demo `gpa`; board `academicGpaOptional` string | Prefer Graph catalog `gpa_band` ordinal |
| Height / weight | Demo + Graph `height_in` / `weight_lb` | Progressive Athletic fit only |
| Parent/coach support | Demo `parentCoachSupport` | Progressive Guardian + Coach modules |
| Graph catalog | `athlete_graph_attribute_definitions` seed | Authoritative keys when writing observations |
| Next action | `decide-recruiting-next-action` (`proof_gap`, etc.) | Triggers may enqueue enrichment requests; actions stay draft-only |

### 2.3 Gaps vs required initial concepts

| Required initial concept | Current intake | Design mapping |
|--------------------------|----------------|----------------|
| Athlete or parent role | Missing | Add **one** choice at wizard start or pre-step; does not change engine payload if stored session-only until persistence exists |
| Age band | Missing | Derive first from `gradYear` + `currentLevel`; ask explicit band only if derivation is ambiguous |
| Football type | `footballType` | Reuse |
| Position | `position` | Reuse |
| Graduation year | `gradYear` | Reuse |
| Current competition level | `currentLevel` | Reuse |
| State or broad region | `statesRegions` (+ `countryPreference`) | Reuse |
| Target level or unsure | `desiredLevels` (min 1; no dedicated Unsure) | Keep levels; add **Unsure / still exploring** as allowed selection that satisfies min-1 without inventing fit |
| GPA range or skip | Optional free-text GPA | Prefer skip + later `gpa_band`; free-text still accepted if present |
| Film status | Optional film URL only | Capture coarse **film status** in initial set (URL optional); missing URL ≠ silence forever |
| Primary goal | Approximate via `urgency` + `notes` | Capture one short **primary goal** chip/sentence in initial set |

---

## 3. Non-negotiable product rules

1. **Fast start, slow deepen.** Anything beyond the initial concept set is progressive.
2. **Deterministic only.** Request creation, priority, dismissal, and re-prompt timing use fixed tables — no LLM ranking for what to ask next.
3. **Explain every ask.** No bare form field without why / improves / who sees / time / required|optional / dismiss / re-prompt (see §7).
4. **Visibility first.** Defaults follow [`ATHLETE_DATA_VISIBILITY_MATRIX.md`](./ATHLETE_DATA_VISIBILITY_MATRIX.md). Academics and youth logistics default `athlete_and_guardian`. Coach verification defaults `coach_relevant`. Passport never receives raw enrichment responses.
5. **Skip is first-class.** GPA may be skipped. Film may be “none yet.” Unsure target level is valid.
6. **No private PII in intake or enrichment free text.** Same blocked patterns as recruiting intake. Guardians join via stakeholder flows — not free-text parent phone/email in profile modules.
7. **Draft-only recruiting.** Enrichment never auto-sends email/SMS or auto-verifies contacts.
8. **Reuse equivalents.** Prefer existing intake / Graph attributes / demo enums over new parallel vocabularies.
9. **One primary progressive ask at a time** in product surfaces (board next action, dashboard card). Queue may hold many requests; UI presents one high-priority request plus optional “Improve profile” list.
10. **Idempotent enqueue.** Same `(athlete_id, module, attribute_key, trigger_key)` does not create duplicate `requested`/`reminded` rows; refresh metadata / due_at instead.

---

## 4. Initial intake concept set (60–90 seconds)

### 4.1 Budget

| Budget | Rule |
|--------|------|
| Target completion | **60–90 seconds** for a first-time user who knows basic athlete facts |
| Hard ceiling | Prefer 5 wizard steps max; do not add a 6th long step for progressive fields |
| Interaction count | Roughly **10–14 decisions** (chips + short text), not essay answers |
| Optional depth | Film URL, GPA band, radius, notes remain skippable without blocking board build |

### 4.2 Canonical initial fields

| Concept key | Capture method | Required? | Existing equivalent | Engine / Graph note |
|-------------|----------------|-----------|---------------------|---------------------|
| `actor_role` | Chip: `athlete` \| `parent` | Required for product persona | None in board intake | Session/profile metadata; not engine-required; parents still fill athlete facts |
| `age_band` | Derived, or chip if needed: `u14` \| `hs_underclass` \| `hs_upperclass` \| `post_hs` \| `adult` | Soft-required | Derive from `gradYear` + `currentLevel` | Not in engine payload today |
| `football_type` | Existing chips | Required | `footballType` | Engine |
| `position` | Existing | Required | `position` | Engine |
| `grad_year` | Existing | Required | `gradYear` | Engine |
| `current_level` | Existing | Required | `currentLevel` | Engine |
| `states_regions` | Existing multi-select | Required (≥1) | `statesRegions` | Engine |
| `target_levels` | Existing multi + **Unsure** | Required (≥1 or Unsure) | `desiredLevels` | Map Unsure → engine-safe sentinel or “open exploring” preset without claiming fit |
| `gpa_band_or_skip` | Band chips or **Skip** | Optional (skip OK) | `academicGpaOptional` → prefer `gpa_band` | Skip does not block build |
| `film_status` | Coarse status chips | Soft-required (may be `no_film`) | Demo `currentFilmStatus`; URL = `filmLinkOptional` | Status drives triggers; URL optional proof |
| `primary_goal` | Short chips + optional one line | Soft-required | Demo `primaryGoal`; board `urgency` / `notes` | Store as support-team goal / opportunity_identity; urgency remains recruiting tempo |

### 4.3 Initial→storage mapping (design)

| Field | Primary store (today / target) | Visibility default |
|-------|-------------------------------|--------------------|
| Actor role | Session / athlete profile metadata (future additive column or metadata jsonb — **not required for this design**) | `athlete_and_guardian` |
| Age band | Observation or profile metadata `age_band` | `athlete_and_guardian` |
| Football / position / grad / level / states / targets | Existing recruiting intake + session | Board package scrub rules (unchanged) |
| GPA band | `athlete_observations` `academic_life_stability.gpa_band` when provided | `athlete_and_guardian` |
| Film status | `opportunity_identity` observation + optional `filmLinkOptional` | `support_team` (URL never auto-promoted to passport) |
| Primary goal | Prefer `athlete_domain_goals` (domain `opportunity_identity`) over overloading `notes` | `support_team` |

Do **not** duplicate engine intake fields into Graph unless a progressive module later needs observation history; board package remains source of truth for match inputs until an explicit sync job is designed.

### 4.4 Age-band derivation (deterministic)

| Inputs | Derived `age_band` |
|--------|-------------------|
| `currentLevel = high_school` and `gradYear` ≥ current calendar year + 3 | `hs_underclass` |
| `currentLevel = high_school` and `gradYear` in {current, +1, +2} | `hs_upperclass` |
| `currentLevel = juco` or `college` | `post_hs` |
| Explicit actor marks youth event / U14 product context (future) | `u14` |
| Ambiguous | Ask once in progressive Academic / Journey — not in initial if derivation succeeds |

Youth privacy: any `u14` / minor path heightens guardian prompts (§8.6) and never unlocks public share without Phase 12 consent rules.

---

## 5. Progressive modules

Modules are **product groups**, not a second ORM. Each maps to Graph domains + optional athlete-graph attribute keys. Completion of a module is defined by its completion checklist (§9); partial completion is normal.

| # | Module key | Purpose | Primary Graph domains | Typical attributes / fields |
|---|------------|---------|----------------------|-----------------------------|
| 1 | `athletic_fit` | Size, measurables, position craft signals that refine match quality | `physical_capacity`, `sport_skill_iq`, `movement_quality`, `game_processing` | `height_in`, `weight_lb`, `forty_yard_s`, `vertical_jump_in`, position craft notes |
| 2 | `academic_fit` | Eligibility / academic conversation readiness | `academic_life_stability` | `gpa_band`, `transcript_status`, coursework notes (non-file first) |
| 3 | `geo_practical_fit` | Distance, travel willingness, cost/logistics constraints | `opportunity_identity`, `academic_life_stability` | `radiusMiles` (intake), stay-near-home preference, travel comfort, barrier tags |
| 4 | `recruiting_proof` | Film, public profile, proof package readiness | `opportunity_identity` | `film_status`, film/profile links, `proof_package_ready` |
| 5 | `journey_context` | Habits, availability, weekly goal framing | `mindset_behavior`, `recovery_availability`, domain goals | Habit ordinal, session availability, active domain goals |
| 6 | `guardian_participation` | Parent/guardian review capacity and consent posture | Stakeholder links + guardian-safe observations | Link status, discussion-sheet completed, academic share consent |
| 7 | `coach_verification` | Coach-confirmed athletic facts (not recruiting outcome claims) | `coach_relevant` observations + coach stakeholder | Position confirmation, film authenticity note, measurable confirmation |

### 5.1 Module ownership

| Module | Default respondent | May also complete |
|--------|--------------------|-------------------|
| Athletic fit | Athlete | Coach (verification), trainer |
| Academic fit | Athlete + guardian | Guardian preferred for minors |
| Geo / practical | Athlete + guardian | Guardian for travel/cost barriers |
| Recruiting proof | Athlete | Parent assist; coach may confirm film |
| Journey context | Athlete | Guardian for schedule barriers |
| Guardian participation | Guardian (or athlete invites) | Athlete initiates invite only |
| Coach verification | Coach | Trainer assist; athlete cannot self-mark “verified” |

### 5.2 What modules must not do

- Replace College Fit ranking or contact-engine matching
- Write `share_safe_passport` without explicit promotion + approval gate
- Collect phones, personal emails, home addresses
- Treat coach verification as “will get recruited”
- Auto-create parent accounts (Phase 8 auth still constrained)

---

## 6. Triggers (deterministic)

Triggers enqueue or raise priority on `athlete_profile_enrichment_requests`. Each trigger has: `trigger_key`, condition, module, default priority, debounce.

| trigger_key | Condition (truthy) | Module | Default priority | Debounce |
|-------------|-------------------|--------|------------------|----------|
| `missing_film` | `film_status` in {`no_film`, unset} OR board `missingProof` contains film OR no usable `filmLinkOptional` after shortlist exists | `recruiting_proof` | `high` | 3 days after dismiss |
| `school_selected_for_outreach` | Athlete marks school for draft outreach / compare intent / “Ready to act” checklist school step | `recruiting_proof` + academic gap check | `high` | Per school id, 7 days |
| `missing_gpa_for_academic_fit` | College-bound target levels selected AND `gpa_band` missing AND not permanently skipped for season | `academic_fit` | `high` when academic_fit gap blocks outreach readiness; else `medium` | 7 days |
| `new_position` | `position` changed vs last completed athletic_fit snapshot / last board intake position | `athletic_fit` | `medium` | Immediate once per change |
| `declining_consistency` | Trend `mindset_behavior` / training consistency down over `28d` **or** demo/training signal `low` after previously higher — only when evidence exists; never invent | `journey_context` | `medium` | 14 days |
| `suspected_barrier` | Open `athlete_domain_barriers` OR geo notes imply travel/cost/academic hold OR support-team sheet marks barrier | `geo_practical_fit` and/or `academic_fit` / `journey_context` by barrier domain | `high` | While barrier `open` |
| `minor_saving_or_sharing_profile` | Age band youth/minor **and** (save passport draft OR create share link OR publish attempt) | `guardian_participation` | `critical`/`high` | Blocks share escalation until guardian path acknowledged (product gate; auth later) |
| `coach_verification_needed` | Measurable or film claimed for passport/share **or** outreach package includes athletic claims without coach_relevant confirmation | `coach_verification` | `medium` ( `high` if share promotion requested) | 14 days |

### 6.1 Additional safe triggers (supporting)

| trigger_key | Condition | Module | Priority |
|-------------|-----------|--------|----------|
| `intake_complete_idle` | Board built; no progressive module touched for 24h | Highest incomplete completion-group module | `low` |
| `proof_gap_next_action` | `decide-recruiting-next-action` returns `proof_gap` | `recruiting_proof` | Align with action priority |
| `radius_unknown_national` | `radiusMiles` empty and athlete selected “stay close to home” style note / geo module incomplete | `geo_practical_fit` | `low` |
| `guardian_invited_incomplete` | Stakeholder guardian `invited` > 7d | `guardian_participation` | `medium` |
| `passport_publish_incomplete` | `passport_publish_ready` false and athlete opens passport builder | `recruiting_proof` | `medium` |

### 6.2 Trigger evaluation order

When multiple triggers fire, enqueue all (idempotent), but **surface** in this order:

1. `minor_saving_or_sharing_profile`
2. `suspected_barrier` (blocking kind)
3. `missing_film` / `proof_gap_next_action`
4. `school_selected_for_outreach`
5. `missing_gpa_for_academic_fit`
6. `coach_verification_needed`
7. `new_position`
8. `declining_consistency`
9. Idle / low priority

---

## 7. Enrichment request contract

Every request row (and every UX presentation of it) MUST carry the following fields — either in columns (`reason`, `priority`, `due_at`, `status`, `visibility`, `domain`, `attribute_key`) or in **required** `metadata` keys:

| Field | Meaning | Storage |
|-------|---------|---------|
| `why` | Why now (plain language) | `reason` + `metadata.why` |
| `improves` | Which completion group(s) / product capability improve | `metadata.improves` = completion group ids |
| `who_can_see` | Audience sentence aligned to visibility | Derived from `visibility` + matrix |
| `estimated_minutes` | Number, typically 0.5–3 | `metadata.estimated_minutes` |
| `requirement` | `required` \| `optional` \| `required_for_action` | `metadata.requirement` |
| `dismissal` | How dismiss works | `metadata.dismissal` policy id (§7.2) |
| `reprompt` | Timing policy | `metadata.reprompt` policy id + `due_at` |
| `module` | Module key | `metadata.module` |
| `trigger_key` | Which trigger created it | `metadata.trigger_key` |
| `attribute_key` | Stable key | column |

### 7.1 Requirement levels

| Level | Meaning |
|-------|---------|
| `optional` | Skip anytime; may soft-reprompt |
| `required_for_action` | Optional for browsing; required before a named action (e.g. outreach draft for selective schools, passport share) |
| `required` | Rare — limited to youth guardian acknowledgment before share, and initial intake concept set |

Board **build** must remain possible with GPA skipped and film = none (today’s optional links). Do not redefine engine schema to hard-require progressive fields.

### 7.2 Dismissal policies

| Policy id | Behavior | Status write |
|-----------|----------|--------------|
| `soft_dismiss` | Hide for re-prompt window; keep history | `dismissed` + `due_at` = now + window |
| `season_skip` | Do not re-ask until new season/grad-year change or explicit “Update academics” | `dismissed` + `metadata.skip_until` |
| `action_blocked_ack` | User acknowledges they cannot proceed with gated action | `dismissed` or remain `requested` if gate must stay |
| `never_ask_attribute` | Strong opt-out for optional attribute only (not safety gates) | `cancelled` + audit |

Dismiss never deletes evidence or observations already saved.

### 7.3 Re-prompt timing policies

| Policy id | Timing |
|-----------|--------|
| `r3d` | 3 days |
| `r7d` | 7 days |
| `r14d` | 14 days |
| `r28d` | 28 days |
| `on_trigger` | Only when trigger fires again (e.g. new school selected) |
| `on_barrier_open` | While related barrier status = `open` |
| `before_share` | Every share/save escalation until guardian path satisfied (minors) |

Status transitions: `requested` → `reminded` (on re-prompt) → `completed` \| `dismissed` \| `expired` \| `cancelled`. Align with `enrichment_request_status` enum.

### 7.4 Priority mapping

Reuse `action_priority`: `low` \| `medium` \| `high` \| `critical` (if enum allows; else map critical→`high` + metadata flag). Match autopilot priorities where bindings exist.

---

## 8. Per-module request catalog (canonical asks)

Each ask below is a template. Implementation clones templates into `athlete_profile_enrichment_requests` when triggers fire.

### 8.1 Athletic fit (`athletic_fit`)

| attribute_key | Why | Improves | Who can see | Est. | Req | Dismissal | Re-prompt |
|---------------|-----|----------|-------------|------|---------|-------------|-----------|
| `height_in` | Match and comparison use size context | Match quality | Support team (coach if promoted) | 0.5m | optional | soft_dismiss | r14d |
| `weight_lb` | Same | Match quality | Support team | 0.5m | optional | soft_dismiss | r14d |
| `forty_yard_s` / `vertical_jump_in` | Measurables refine athletic fit notes — not promises | Match quality; Passport readiness (after verify) | Support team; coach_relevant after coach verify | 1m | optional | soft_dismiss | r28d |
| Position craft note | Clarifies role after position change | Match quality; Journey | Coach-relevant when appropriate | 2m | optional | soft_dismiss | on_trigger `new_position` |

### 8.2 Academic fit (`academic_fit`)

| attribute_key | Why | Improves | Who can see | Est. | Req | Dismissal | Re-prompt |
|---------------|-----|----------|-------------|------|---------|-------------|-----------|
| `gpa_band` | Academic conversations and academic-fit shortlist honesty | Academic readiness; Contact readiness when school selected | Athlete + guardian | 0.5m | required_for_action (outreach to selective academic programs) else optional | season_skip allowed | r7d or on_trigger `school_selected_for_outreach` |
| `transcript_status` | Tracks whether transcript work is pending | Academic readiness | Athlete + guardian | 1m | optional | soft_dismiss | r14d |

### 8.3 Geographic and practical fit (`geo_practical_fit`)

| attribute_key / field | Why | Improves | Who can see | Est. | Req | Dismissal | Re-prompt |
|-----------------------|-----|----------|-------------|------|---------|-------------|-----------|
| Travel radius / stay-near-home | Improves practical shortlist interpretation | Match quality | Support team | 1m | optional | soft_dismiss | r28d |
| Cost / travel barrier tag | Prevents wasted outreach when logistics block | Match quality; Journey; Support-team alignment | Athlete + guardian (barriers) | 1–2m | optional | soft_dismiss | on_barrier_open |

### 8.4 Recruiting proof (`recruiting_proof`)

| attribute_key / field | Why | Improves | Who can see | Est. | Req | Dismissal | Re-prompt |
|-----------------------|-----|----------|-------------|------|---------|-------------|-----------|
| `film_status` (+ optional link) | Proof gaps block credible drafts | Contact readiness; Passport readiness; Match quality explanation | Support team | 1–3m | required_for_action before claiming film-ready drafts | soft_dismiss | r3d while `missing_film` |
| Public profile link | Gives coaches a stable public page reference | Contact readiness | Support team | 1m | optional | soft_dismiss | r14d |
| `proof_package_ready` self-check | Aligns weekly next action with proof reality | Passport readiness | Support team | 1m | optional | soft_dismiss | on_trigger passport |

### 8.5 Journey context (`journey_context`)

| attribute_key | Why | Improves | Who can see | Est. | Req | Dismissal | Re-prompt |
|---------------|-----|----------|-------------|------|---------|-------------|-----------|
| Weekly habit / training consistency | Explains declining consistency without inventing metrics | Journey understanding | Athlete + guardian | 1m | optional | soft_dismiss | r14d / declining_consistency |
| Session availability note | Helps parent/coach planning | Support-team alignment; Journey | Support team | 1m | optional | soft_dismiss | r28d |
| Primary goal refresh | Keeps weekly next-action language aligned | Journey understanding | Support team | 1m | optional | soft_dismiss | r28d |

### 8.6 Guardian participation (`guardian_participation`)

| attribute_key / event | Why | Improves | Who can see | Est. | Req | Dismissal | Re-prompt |
|-----------------------|-----|----------|-------------|------|---------|-------------|-----------|
| Guardian link invite | Youth share/save needs family visibility | Support-team alignment; Passport readiness | Athlete + guardian | 2m | required for minor share path | action_blocked_ack only | before_share |
| Family reviewed board (engagement evidence) | Support-team review sheet completed | Support-team alignment | Athlete + guardian | 5–10m discussion | optional / required_for_action for family sign-off workflows | soft_dismiss | r7d |

No collection of guardian phone/email in free-text enrichment — invite flows only when Phase 8 authorizes.

### 8.7 Coach verification (`coach_verification`)

| attribute_key / event | Why | Improves | Who can see | Est. | Req | Dismissal | Re-prompt |
|-----------------------|-----|----------|-------------|------|---------|-------------|-----------|
| Position / film confirmation | Separates self-report from coach_relevant evidence | Passport readiness; Contact readiness credibility | Coach-relevant | 2–5m | required_for_action before passport claim “coach verified” | soft_dismiss | r14d / share promotion |
| Measurable confirmation | Prevents unverified measurables on share surfaces | Passport readiness | Coach-relevant | 2m | required_for_action for share of measurables | soft_dismiss | on_trigger |

Athlete may **request** verification; only coach/trainer source may set verification observations.

---

## 9. Completion groups

Completion groups are **readiness rollups** for product language. They are not Graph domains and not passport visibility. Score deterministically from field presence + verification flags.

| Group id | Label | Meaning | Mostly fed by modules |
|----------|-------|---------|------------------------|
| `match_quality` | Match quality | Enough athletic + geo + level context for explainable shortlist | Athletic, Geo, initial intake |
| `contact_readiness` | Contact readiness | Enough proof + academic honesty to draft outreach for selected schools | Proof, Academic, Coach verify |
| `passport_readiness` | Passport readiness | Share-safe proof candidates prepared; unverified claims gated | Proof, Coach verify, Guardian (minors) |
| `academic_readiness` | Academic readiness | GPA band or explicit skip + transcript stance known | Academic |
| `support_team_alignment` | Support-team alignment | Guardian/coach participation state known | Guardian, Coach, Journey |
| `journey_understanding` | Journey understanding | Goals, habits, barriers captured enough for weekly next-action tone | Journey, barriers |

### 9.1 Minimum criteria (deterministic)

| Group | Green (minimum) | Yellow | Red |
|-------|-----------------|--------|-----|
| Match quality | Initial concept set complete (incl. Unsure OK) + position + regions + levels | Missing radius preference when “near home” noted OR missing height/weight | Missing position/grad/level/regions |
| Contact readiness | Film status ≠ unknown; if status needs film, link or explicit raw-clips plan; sources verified per board rules | Film none but acknowledged; GPA skipped with skip flag | School selected for outreach + missing film and GPA with no skip |
| Passport readiness | At least one proof asset + no pending minor guardian block | Proof present, coach verify pending | Share attempted with guardian/coach gates open |
| Academic readiness | `gpa_band` present OR season_skip | Skip without season marker | College targets + no GPA + no skip + outreach gated |
| Support-team alignment | `parentCoachSupport`-equivalent known OR guardian link state known | Unknown support | Minor share without guardian path |
| Journey understanding | Primary goal present + no unexplained open critical barrier | Goal present, habits unknown | Declining consistency with no journey response |

### 9.2 Relationship to existing readiness helpers

`compute-athlete-readiness.ts` (demo value loop) already scores film, GPA, goal, support. Progressive groups should **converge conceptually** with those categories without requiring the demo panel as production source of truth. Board next-action `proof_gap` feeds `contact_readiness` / `recruiting_proof`.

---

## 10. Persistence & service extension points (future implementation)

**Do not implement in this design pass.**

| Concern | Extension point |
|---------|-----------------|
| Request queue | Existing `athlete_profile_enrichment_requests` |
| Answers | `athlete_observations` (+ optional evidence); barriers → `athlete_domain_barriers` |
| Goals | `athlete_domain_goals` (leave `athlete_profiles.goals` jsonb untouched unless operator promote) |
| Stakeholders | `athlete_stakeholder_links` alongside `guardians` |
| Decision helper | New pure module e.g. `src/lib/athlete-graph/decide-enrichment-requests.ts` (deterministic) |
| UI | Board next-action card + optional dashboard progressive panel — additive |
| Intake | Prefer field remap / soft additions inside existing wizard; no engine contract break |
| Feature flag | Optional progressive UI flag until Phase 5 checks green |

### 10.1 Migration?

Not required for design. Additive attribute keys (`film_status`, `age_band`, travel preference) may need catalog seed rows later — additive inserts only. No destructive migration.

### 10.2 Public contract?

No change to public APIs in this design. Future reads must be visibility-filtered; passport share remains allowlist-only.

---

## 11. Safety & trust alignment

- No outcome guarantees in enrichment copy (“improves match quality” ≠ “gets you recruited”).
- Academic data stays `athlete_and_guardian` by default.
- Barriers never default onto passport.
- Film links are public recruiting URLs only — not private Drive folders with PII.
- Coach verification is evidence labeling, not endorsement of scholarship outcomes.
- Investor / public surfaces must not dump progressive request queues or private observations.

---

## 12. Acceptance criteria for a later implementation phase

1. Initial board intake still completable in ~60–90 seconds with the concept set in §4.
2. Progressive asks never appear as unexplained fields.
3. Triggers in §6 produce idempotent enrichment rows with full metadata contract §7.
4. Dismissal / re-prompt follow §7.2–7.3.
5. Completion groups expose deterministic green/yellow/red without fictional fill.
6. Visibility matrix enforced on write and read.
7. Typecheck, lint, targeted tests, build, and smoke for intake + one enrichment path — per football beta workflow.
8. Commit only when Phase 5 checks pass (per rules).

---

## 13. Explicit non-goals (this design)

- Rewriting RecruitingIntakeForm or passport APIs in this pass
- Parent account / invitation product (beyond request rules)
- Replacing demo value-loop UI wholesale
- AI-authored “what should we ask next”
- Auto outreach or auto coach email for verification
- Production migrate of Graph schema (already constrained by Phase 4)

---

## 14. Rollback (when implemented later)

1. Feature-flag off progressive UI writers.
2. Stop enqueue job / helper.
3. Soft-archive open enrichment requests (`cancelled` / `archived_at`).
4. Do not drop Phase 4 tables; follow [`ATHLETE_GRAPH_ROLLBACK.md`](./ATHLETE_GRAPH_ROLLBACK.md) only if rolling back entire progressive layer.

# Athlete Graph Data Model (additive design)

**Status:** Implemented additively — see applied migration `0015_athlete_graph_progressive` and `src/lib/athlete-graph/*` progressive layer.  
**Phase:** Football beta Phase 4 — Durable Athlete Graph data  
**Related:** [`ATHLETE_DATA_VISIBILITY_MATRIX.md`](./ATHLETE_DATA_VISIBILITY_MATRIX.md), [`ATHLETE_GRAPH_MIGRATION_PLAN.md`](./ATHLETE_GRAPH_MIGRATION_PLAN.md), [`ATHLETE_GRAPH_ROLLBACK.md`](./ATHLETE_GRAPH_ROLLBACK.md)  
**Authority:** [`FOOTBALL_BETA_DEVELOPMENT_RULES.md`](./FOOTBALL_BETA_DEVELOPMENT_RULES.md), [`FOOTBALL_BETA_COMPLETION_AUDIT.md`](./FOOTBALL_BETA_COMPLETION_AUDIT.md), [`SAFETY_AND_TRUST_RULES.md`](./SAFETY_AND_TRUST_RULES.md)

---

## 1. Additive implementability verdict

**Yes — this design can be implemented additively.**

| Check | Result |
|-------|--------|
| ORM / DB provider change | Not required — Drizzle + Postgres remains |
| Existing tables rewritten | No — reuse + side tables only |
| Engine / recruiting-board contracts | Untouched |
| Auth replacement | Not required for schema design |
| Next migration slot | `0015+` after `0014_recruiting_board_external_engine` |
| Silent API contract break | Avoided — new reads are opt-in behind visibility filters |

Residual production risks (Command Center SSR/`DATABASE_URL`, demo-athlete-only wiring, unused HTTP role enforcement) are **deployment/auth gaps**, not blockers to an additive schema. Do not invent architectural rewrites to “fix” those gaps in Phase 4.

**This document does not generate SQL, Drizzle schema, or application code.**

---

## 2. Current vs target architecture

### Current (shipped)

Athlete Graph today is an **assembly layer**, not a property graph database:

1. `buildAthleteContext(db, athleteId)` fans out reads across profile, performance, content, recruiting, brand, reports, agents, plans.
2. `computeMomentumScores` derives five momentum scores.
3. `athlete_graph_snapshots` stores a **thin** `graph_json` + momentum columns.
4. Dashboard/`getAthleteGraph` bundles context + latest snapshot metadata + plan history.

There is **no** dedicated observations entity, eight-domain persistence, graph visibility ACL, progressive enrichment requests, or unified graph evidence table.

### Target (additive)

Keep the assembly layer. Add a **progressive durable layer** keyed by eight capability domains, with visibility on every sensitive row. Snapshots remain a **derived projection**, not the source of truth for observations/goals/barriers.

```mermaid
flowchart TB
  subgraph reused [Reused tables]
    Athletes[athletes]
    Profiles[athlete_profiles]
    Snapshots[athlete_graph_snapshots]
    Actions[autopilot_actions]
    Perf[performance_*]
    Passport[passport_proof_cards]
    Guardians[guardians]
    Review[review_events]
  end

  subgraph progressive [New progressive layer]
    AttrDefs[athlete_graph_attribute_definitions]
    Obs[athlete_observations]
    Evidence[athlete_graph_evidence]
    Goals[athlete_domain_goals]
    Barriers[athlete_domain_barriers]
    Bindings[athlete_graph_action_bindings]
    Trends[athlete_domain_trends]
    Stakeholders[athlete_stakeholder_links]
    Enrichment[athlete_profile_enrichment_requests]
    Engagement[athlete_engagement_evidence]
    Audit[athlete_graph_audit_events]
  end

  Athletes --> Obs
  Athletes --> Goals
  AttrDefs --> Obs
  Actions --> Bindings
  Goals --> Bindings
  Passport --> Evidence
  Perf --> progressive
  Guardians --> Stakeholders
```

### Domain naming note

These **eight capability domains** are **not** the ecosystem `DATA_FLOW_NODES` (Train → Graph → Momentum → …). Journey UI (Phase 7) may later *read* these domains; do not merge the catalogs.

| Domain key | Purpose (short) |
|------------|-----------------|
| `physical_capacity` | Strength, speed, size, load tolerance |
| `movement_quality` | Mechanics, fluidity, injury-risk movement notes (non-clinical) |
| `game_processing` | Decision speed, anticipation, play recognition |
| `sport_skill_iq` | Position skills, scheme fit cognitive craft |
| `recovery_availability` | Sleep, readiness-to-train organization, return-to-training support |
| `mindset_behavior` | Habits, accountability, communication |
| `academic_life_stability` | School, schedule, life logistics (youth-sensitive) |
| `opportunity_identity` | Brand, recruiting/opportunity readiness, narrative |

---

## 3. Existing entities reused (do not duplicate)

| Concern | Table / field | Design stance |
|---------|---------------|---------------|
| Athlete identity | `athletes`, `users`, `user_role` | Reuse |
| Profile narrative | `athlete_profiles` | Keep; **do not replace** `goals` jsonb `string[]` |
| Graph snapshots / momentum | `athlete_graph_snapshots` | Keep; optional later wider `graph_json` only if versioned |
| Actions | `autopilot_actions`, `autopilot_plans` | Reuse via `athlete_graph_action_bindings` — **no second action system** |
| Performance measurements | `performance_assessments`, `movement_metrics`, `gamespeed_scores`, `training_sessions`, `recovery_logs` | Reuse as sources; link via assessment links / evidence polymorphism |
| Passport assessment reports | `athlete_assessment_reports` | Reuse for share-facing report linkage |
| Shareable proof | `passport_proof_cards` | Optional FK from graph evidence |
| Passport share visibility | `passport_visibility` (`internal` \| `private_share` \| `public_demo`) | **Do not overload** — use new `athlete_data_visibility` |
| Guardians | `guardians` | Keep guardian-specific; stakeholder links may reference `guardian_id` |
| Recruiting activity | `recruiting_targets`, `coach_outreach`, `recruiting_board_*` | Stay out of graph core; cite via polymorphic evidence only |
| Approval audit | `review_events` | Keep for approval workflows; graph mutations use `athlete_graph_audit_events` |
| Brand narrative | `brand_profiles` | Unchanged; opportunity_identity may cite later |

### Explicit non-duplication rules

1. **Goals:** `athlete_profiles.goals` remains legacy free-text list. Structured goals live in `athlete_domain_goals`.
2. **Actions:** Do not create `athlete_actions`. Bind to `autopilot_actions`.
3. **Momentum:** Do not create a momentum table. Scores stay computed + snapshot columns.
4. **Guardians:** Do not rename `guardians` into stakeholders. Add `athlete_stakeholder_links` alongside.
5. **Evidence:** Do not replace `passport_proof_cards`. Graph evidence can link to them.
6. **Visibility:** Graph scopes ≠ passport visibility enum.

---

## 4. New enums

All additive `pgEnum` values. Prefer Drizzle module `src/db/schema/athlete-graph.ts` (future implementation).

### `athlete_graph_domain`

```
physical_capacity
movement_quality
game_processing
sport_skill_iq
recovery_availability
mindset_behavior
academic_life_stability
opportunity_identity
```

### `athlete_data_visibility`

```
athlete_private
athlete_and_guardian
support_team
coach_relevant
share_safe_passport
operator_only
```

See [`ATHLETE_DATA_VISIBILITY_MATRIX.md`](./ATHLETE_DATA_VISIBILITY_MATRIX.md) for enforcement.

### Supporting enums

| Enum | Values |
|------|--------|
| `observation_source` | `athlete_self` \| `guardian` \| `coach` \| `trainer` \| `operator` \| `imported` \| `system_derived` |
| `observation_value_type` | `number` \| `text` \| `boolean` \| `ordinal` \| `json` |
| `evidence_kind` | `metric` \| `note` \| `media_ref` \| `assessment` \| `recruiting_citation` \| `engagement` \| `other` |
| `domain_goal_status` | `draft` \| `active` \| `paused` \| `achieved` \| `abandoned` \| `archived` |
| `domain_barrier_status` | `open` \| `mitigating` \| `resolved` \| `accepted` \| `archived` |
| `enrichment_request_status` | `requested` \| `reminded` \| `completed` \| `dismissed` \| `expired` \| `cancelled` |
| `stakeholder_role` | `guardian` \| `coach` \| `trainer` \| `operator` \| `other` |
| `stakeholder_link_status` | `invited` \| `active` \| `paused` \| `revoked` |
| `trend_direction` | `up` \| `flat` \| `down` \| `insufficient_data` |
| `trend_window` | `7d` \| `28d` \| `90d` \| `season` \| `custom` |
| `graph_audit_action` | `create` \| `update` \| `archive` \| `restore` \| `visibility_change` \| `read_sensitive` \| `enrichment_complete` \| `bind_action` \| `seed_import` |

---

## 5. New entities

### Conventions

- PK: `uuid` `defaultRandom()`
- Timestamps: `timestamptz` `created_at` / `updated_at` where mutable; audit append-only has `created_at` only
- FKs: default `ON DELETE no action ON UPDATE no action` (repo convention)
- Soft-archive: `archived_at timestamptz null` on progressive athlete rows; product APIs prefer archive over hard delete
- Every sensitive athlete-owned row includes `visibility athlete_data_visibility not null`

---

### 5.1 `athlete_graph_attribute_definitions`

Catalog of measurable/trackable attributes per domain (global, not per-athlete).

| Column | Type | Null | Notes |
|--------|------|------|-------|
| `id` | uuid PK | no | |
| `domain` | `athlete_graph_domain` | no | |
| `attribute_key` | text | no | Stable key, e.g. `vertical_jump_in` |
| `label` | text | no | Display label |
| `description` | text | yes | |
| `value_type` | `observation_value_type` | no | |
| `unit` | text | yes | e.g. `in`, `s`, `lbs` |
| `ordinal_labels` | jsonb | yes | For ordinal types |
| `is_active` | boolean | no | default `true` |
| `sort_order` | integer | no | default `0` |
| `default_visibility` | `athlete_data_visibility` | no | Suggested visibility for new observations |
| `created_at` | timestamptz | no | |
| `updated_at` | timestamptz | no | |

**Constraints / indexes**

- `UNIQUE (domain, attribute_key)`
- Index `(domain, is_active, sort_order)`
- Do not hard-delete if referenced by observations; deactivate via `is_active = false`

---

### 5.2 `athlete_observations`

Athlete-scoped observed values against attribute definitions.

| Column | Type | Null | Notes |
|--------|------|------|-------|
| `id` | uuid PK | no | |
| `athlete_id` | uuid FK → `athletes.id` | no | |
| `attribute_definition_id` | uuid FK → defs | no | |
| `domain` | `athlete_graph_domain` | no | Denormalized from def for query locality |
| `visibility` | `athlete_data_visibility` | no | |
| `source` | `observation_source` | no | |
| `value_number` | real | yes | Exactly one value_* populated per value_type rules |
| `value_text` | text | yes | |
| `value_boolean` | boolean | yes | |
| `value_ordinal` | integer | yes | |
| `value_json` | jsonb | yes | |
| `unit` | text | yes | Snapshot of unit at write |
| `observed_at` | timestamptz | no | When the fact was true/observed |
| `recorded_at` | timestamptz | no | When written to system (default now) |
| `recorded_by_user_id` | uuid FK → `users.id` | yes | |
| `recorded_by_label` | text | yes | For operator/demo without user session |
| `notes` | text | yes | Keep non-clinical; no medical claims |
| `evidence_id` | uuid FK → `athlete_graph_evidence.id` | yes | Optional backing evidence |
| `metadata` | jsonb | no | default `{}` |
| `archived_at` | timestamptz | yes | Soft-archive |
| `created_at` | timestamptz | no | |
| `updated_at` | timestamptz | no | |

**Constraints / indexes**

- Check (app-enforced, optional DB check later): value matches `value_type`
- Index `(athlete_id, domain, observed_at DESC)`
- Index `(athlete_id, visibility)`
- Index `(attribute_definition_id, observed_at DESC)`
- Partial index `(athlete_id, attribute_definition_id, observed_at DESC) WHERE archived_at IS NULL`

---

### 5.3 `athlete_graph_evidence`

Unified graph evidence. Complements — does not replace — `passport_proof_cards`.

| Column | Type | Null | Notes |
|--------|------|------|-------|
| `id` | uuid PK | no | |
| `athlete_id` | uuid FK → `athletes.id` | no | |
| `domain` | `athlete_graph_domain` | yes | Null if cross-domain |
| `visibility` | `athlete_data_visibility` | no | |
| `kind` | `evidence_kind` | no | |
| `title` | text | no | |
| `summary` | text | yes | |
| `uri` | text | yes | Prefer non-PII URLs; never private message links |
| `confidence_score` | real | yes | 0–1 |
| `passport_proof_card_id` | uuid FK → `passport_proof_cards.id` | yes | Optional promotion path |
| `source_entity_type` | text | yes | e.g. `movement_metrics`, `performance_assessments`, `recruiting_board_targets` |
| `source_entity_id` | text | yes | UUID or text id as string |
| `approval_status` | `approval_status` (existing enum) | no | default `draft` for share promotion |
| `recorded_by_user_id` | uuid FK → `users.id` | yes | |
| `recorded_by_label` | text | yes | |
| `metadata` | jsonb | no | default `{}` |
| `archived_at` | timestamptz | yes | |
| `created_at` | timestamptz | no | |
| `updated_at` | timestamptz | no | |

**Constraints / indexes**

- Index `(athlete_id, domain, created_at DESC)`
- Index `(athlete_id, visibility)`
- Index `(passport_proof_card_id)` where not null
- Index `(source_entity_type, source_entity_id)`

**Promotion rule:** Only rows with `visibility = share_safe_passport` **and** `approval_status = approved` (and typically a linked proof card) may appear on passport share surfaces. See visibility matrix.

---

### 5.4 `athlete_domain_goals`

Structured goals per domain. Parallel to `athlete_profiles.goals` jsonb.

| Column | Type | Null | Notes |
|--------|------|------|-------|
| `id` | uuid PK | no | |
| `athlete_id` | uuid FK → `athletes.id` | no | |
| `domain` | `athlete_graph_domain` | no | |
| `visibility` | `athlete_data_visibility` | no | |
| `title` | text | no | |
| `description` | text | yes | |
| `status` | `domain_goal_status` | no | default `draft` |
| `target_summary` | text | yes | Human target |
| `target_attribute_definition_id` | uuid FK → defs | yes | Optional measurable target |
| `target_value_number` | real | yes | |
| `due_at` | timestamptz | yes | |
| `priority` | `action_priority` (existing) | no | default `medium` |
| `created_by_user_id` | uuid FK → `users.id` | yes | |
| `created_by_label` | text | yes | |
| `metadata` | jsonb | no | default `{}` |
| `archived_at` | timestamptz | yes | Prefer `status = archived` + timestamp |
| `created_at` | timestamptz | no | |
| `updated_at` | timestamptz | no | |

**Indexes:** `(athlete_id, domain, status)`, `(athlete_id, visibility)`, `(athlete_id, due_at)`

---

### 5.5 `athlete_domain_barriers`

Blockers for domain progress or specific goals.

| Column | Type | Null | Notes |
|--------|------|------|-------|
| `id` | uuid PK | no | |
| `athlete_id` | uuid FK → `athletes.id` | no | |
| `domain` | `athlete_graph_domain` | no | |
| `goal_id` | uuid FK → `athlete_domain_goals.id` | yes | |
| `visibility` | `athlete_data_visibility` | no | Often higher privacy for academics/mindset |
| `title` | text | no | |
| `description` | text | yes | |
| `status` | `domain_barrier_status` | no | default `open` |
| `severity_notes` | text | yes | |
| `metadata` | jsonb | no | default `{}` |
| `archived_at` | timestamptz | yes | |
| `created_at` | timestamptz | no | |
| `updated_at` | timestamptz | no | |

**Indexes:** `(athlete_id, domain, status)`, `(goal_id)`, `(athlete_id, visibility)`

---

### 5.6 `athlete_graph_action_bindings`

Binds existing autopilot actions into domains (and optional goals/barriers).

| Column | Type | Null | Notes |
|--------|------|------|-------|
| `id` | uuid PK | no | |
| `athlete_id` | uuid FK → `athletes.id` | no | Denormalized; must match action’s athlete |
| `autopilot_action_id` | uuid FK → `autopilot_actions.id` | no | |
| `domain` | `athlete_graph_domain` | no | |
| `goal_id` | uuid FK → goals | yes | |
| `barrier_id` | uuid FK → barriers | yes | |
| `visibility` | `athlete_data_visibility` | no | For graph surfaces; action table unchanged |
| `metadata` | jsonb | no | default `{}` |
| `created_at` | timestamptz | no | |
| `updated_at` | timestamptz | no | |

**Constraints / indexes**

- `UNIQUE (autopilot_action_id, domain)`
- Index `(athlete_id, domain)`
- Index `(goal_id)`, `(barrier_id)`
- App rule: `athlete_id` must equal `autopilot_actions.athlete_id`

---

### 5.7 `athlete_domain_assessment_links`

Links existing assessment rows to domains (and optional evidence).

| Column | Type | Null | Notes |
|--------|------|------|-------|
| `id` | uuid PK | no | |
| `athlete_id` | uuid FK → `athletes.id` | no | |
| `domain` | `athlete_graph_domain` | no | |
| `visibility` | `athlete_data_visibility` | no | |
| `performance_assessment_id` | uuid FK → `performance_assessments.id` | yes | |
| `assessment_report_id` | uuid FK → `athlete_assessment_reports.id` | yes | |
| `evidence_id` | uuid FK → evidence | yes | |
| `label` | text | yes | |
| `metadata` | jsonb | no | default `{}` |
| `created_at` | timestamptz | no | |

**Constraints**

- Check: at least one of `performance_assessment_id` or `assessment_report_id` is non-null
- Index `(athlete_id, domain)`, `(performance_assessment_id)`, `(assessment_report_id)`

---

### 5.8 `athlete_domain_trends`

Durable **computed** trend snapshots. Not live fictional metrics.

| Column | Type | Null | Notes |
|--------|------|------|-------|
| `id` | uuid PK | no | |
| `athlete_id` | uuid FK → `athletes.id` | no | |
| `domain` | `athlete_graph_domain` | no | |
| `attribute_definition_id` | uuid FK → defs | yes | Null for domain-level rollup |
| `attribute_key` | text | yes | Denormalized key |
| `visibility` | `athlete_data_visibility` | no | |
| `window` | `trend_window` | no | |
| `window_start` | timestamptz | no | |
| `window_end` | timestamptz | no | |
| `direction` | `trend_direction` | no | |
| `score_delta` | real | yes | |
| `sample_count` | integer | no | default `0` |
| `inputs_json` | jsonb | no | Observation/evidence ids used; no raw PII |
| `computed_at` | timestamptz | no | |
| `computed_by_label` | text | yes | e.g. `job:trend-rollup` |
| `metadata` | jsonb | no | default `{}` |
| `created_at` | timestamptz | no | |

**Indexes:** `(athlete_id, domain, computed_at DESC)`, `(athlete_id, attribute_definition_id, window, computed_at DESC)`

**Rule:** If `sample_count = 0` or insufficient inputs → `direction = insufficient_data`. Never invent deltas.

---

### 5.9 `athlete_stakeholder_links`

Collaboration edges. Does **not** replace `guardians`.

| Column | Type | Null | Notes |
|--------|------|------|-------|
| `id` | uuid PK | no | |
| `athlete_id` | uuid FK → `athletes.id` | no | |
| `user_id` | uuid FK → `users.id` | yes | Null only for pending invite without account |
| `guardian_id` | uuid FK → `guardians.id` | yes | When role = guardian and linked |
| `role` | `stakeholder_role` | no | |
| `status` | `stakeholder_link_status` | no | default `invited` |
| `display_label` | text | yes | Coach name etc. when user not linked |
| `can_read_scopes` | jsonb | no | Allowlist of `athlete_data_visibility` values this link may read; default by role (see matrix) |
| `can_write_scopes` | jsonb | no | Write allowlist |
| `invited_at` | timestamptz | yes | |
| `activated_at` | timestamptz | yes | |
| `revoked_at` | timestamptz | yes | |
| `metadata` | jsonb | no | default `{}` |
| `created_at` | timestamptz | no | |
| `updated_at` | timestamptz | no | |

**Constraints / indexes**

- Partial unique: `(athlete_id, user_id, role) WHERE status IN ('invited','active','paused') AND user_id IS NOT NULL`
- Index `(athlete_id, status)`, `(user_id, status)`, `(guardian_id)`
- App rule: when `guardian_id` set, `role` must be `guardian`

**Auth note:** HTTP auth remains env/flag-gated today. This table designs the **permission graph** for Phases 8/12 without replacing auth.

---

### 5.10 `athlete_profile_enrichment_requests`

Progressive profile asks (Phase 5-ready).

| Column | Type | Null | Notes |
|--------|------|------|-------|
| `id` | uuid PK | no | |
| `athlete_id` | uuid FK → `athletes.id` | no | |
| `domain` | `athlete_graph_domain` | no | |
| `attribute_definition_id` | uuid FK → defs | yes | |
| `attribute_key` | text | yes | Stable even if def missing |
| `visibility` | `athlete_data_visibility` | no | Visibility of the *request* metadata to support team |
| `reason` | text | no | Why this field matters |
| `status` | `enrichment_request_status` | no | default `requested` |
| `priority` | `action_priority` | no | default `medium` |
| `requested_by_user_id` | uuid FK → users | yes | |
| `requested_by_label` | text | yes | |
| `due_at` | timestamptz | yes | |
| `completed_observation_id` | uuid FK → observations | yes | Set on complete |
| `completed_at` | timestamptz | yes | |
| `metadata` | jsonb | no | default `{}` |
| `archived_at` | timestamptz | yes | |
| `created_at` | timestamptz | no | |
| `updated_at` | timestamptz | no | |

**Indexes:** `(athlete_id, status, due_at)`, `(athlete_id, domain)`, `(attribute_definition_id)`

---

### 5.11 `athlete_engagement_evidence`

Evidence-based engagement stage facts (Phase 9-ready). No fictional live counters.

| Column | Type | Null | Notes |
|--------|------|------|-------|
| `id` | uuid PK | no | |
| `athlete_id` | uuid FK → `athletes.id` | no | |
| `domain` | `athlete_graph_domain` | yes | Often `opportunity_identity` |
| `visibility` | `athlete_data_visibility` | no | |
| `stage_key` | text | no | Stable key, e.g. `proof_packaged`, `family_reviewed` |
| `title` | text | no | |
| `summary` | text | yes | Factual only |
| `observed_at` | timestamptz | no | |
| `evidence_id` | uuid FK → `athlete_graph_evidence.id` | yes | |
| `source_entity_type` | text | yes | e.g. recruiting board session |
| `source_entity_id` | text | yes | |
| `metadata` | jsonb | no | default `{}` |
| `archived_at` | timestamptz | yes | |
| `created_at` | timestamptz | no | |
| `updated_at` | timestamptz | no | |

**Indexes:** `(athlete_id, stage_key, observed_at DESC)`, `(athlete_id, visibility)`, `(evidence_id)`

**Rule:** Stage keys describe **completed evidentiary events**, not predicted outcomes. Align copy with `SAFETY_AND_TRUST_RULES.md`.

---

### 5.12 `athlete_graph_audit_events`

Immutable append-only audit for graph data mutations and sensitive reads.

| Column | Type | Null | Notes |
|--------|------|------|-------|
| `id` | uuid PK | no | |
| `athlete_id` | uuid FK → `athletes.id` | yes | Null only for catalog/seed ops |
| `actor_user_id` | uuid FK → `users.id` | yes | |
| `actor_label` | text | yes | Required if no user |
| `action` | `graph_audit_action` | no | |
| `entity_type` | text | no | Table/logical name |
| `entity_id` | text | no | |
| `visibility_before` | `athlete_data_visibility` | yes | |
| `visibility_after` | `athlete_data_visibility` | yes | |
| `summary` | text | yes | Human one-liner; no secrets |
| `before_json` | jsonb | yes | Redacted snapshots only |
| `after_json` | jsonb | yes | Redacted snapshots only |
| `metadata` | jsonb | no | default `{}` |
| `created_at` | timestamptz | no | |

**Constraints / indexes**

- **No UPDATE / DELETE** from application or migration rollback of rows (table may be dropped only as whole in design rollback)
- Index `(athlete_id, created_at DESC)`
- Index `(entity_type, entity_id)`
- Index `(action, created_at DESC)`

**Relationship to `review_events`:** `review_events` remains approval workflow audit (`submitted` / `approved` / …). Graph audit covers data plane create/update/archive/visibility/read_sensitive. Prefer writing both when an approval also mutates graph evidence visibility.

---

## 6. Relationship diagram (ER)

```mermaid
erDiagram
  athletes ||--o| athlete_profiles : has
  athletes ||--o{ athlete_graph_snapshots : snapshots
  athletes ||--o{ athlete_observations : observes
  athletes ||--o{ athlete_domain_goals : goals
  athletes ||--o{ athlete_domain_barriers : barriers
  athletes ||--o{ athlete_graph_evidence : evidence
  athletes ||--o{ athlete_stakeholder_links : stakeholders
  athletes ||--o{ athlete_profile_enrichment_requests : enrichment
  athletes ||--o{ athlete_domain_trends : trends
  athletes ||--o{ athlete_engagement_evidence : engagement
  athletes ||--o{ athlete_graph_audit_events : audit
  athletes ||--o{ athlete_graph_action_bindings : binds
  athletes ||--o{ athlete_domain_assessment_links : assesses
  athlete_graph_attribute_definitions ||--o{ athlete_observations : defines
  athlete_domain_goals ||--o{ athlete_graph_action_bindings : goalBind
  athlete_domain_barriers ||--o{ athlete_graph_action_bindings : barrierBind
  autopilot_actions ||--o{ athlete_graph_action_bindings : reuses
  passport_proof_cards ||--o{ athlete_graph_evidence : optionalLink
  performance_assessments ||--o{ athlete_domain_assessment_links : links
  athlete_assessment_reports ||--o{ athlete_domain_assessment_links : reports
  guardians ||--o| athlete_stakeholder_links : optionalGuardian
  athlete_graph_evidence ||--o{ athlete_observations : backs
  athlete_graph_evidence ||--o{ athlete_engagement_evidence : backsEngagement
```

---

## 7. Delete behavior

| Entity | Product delete | DB FK on athlete delete | Notes |
|--------|----------------|-------------------------|-------|
| Attribute definitions | Soft deactivate (`is_active`) | N/A | Hard delete blocked if observations reference |
| Observations / goals / barriers / evidence / enrichment / engagement / trends / bindings / assessment links | Soft-archive / status | `NO ACTION` | No cascade proposed |
| Stakeholder links | `status = revoked` + `revoked_at` | `NO ACTION` | |
| Audit events | **Forbidden** | `NO ACTION` | Append-only |
| Existing snapshots / autopilot / passport / guardians | Unchanged | Unchanged | Out of scope |

Admin athlete hard-delete remains a **manual runbook** (orphan cleanup), not an application cascade. Matches existing FK style.

---

## 8. Audit behavior

1. Every create/update/archive/visibility_change/bind_action on progressive tables writes `athlete_graph_audit_events`.
2. `read_sensitive` recommended when exporting `athlete_private` / `operator_only` / `academic_life_stability` barriers outside Command Center.
3. Seed/import jobs use `action = seed_import`, `actor_label = migration:0015-seed` (or job name).
4. Redact phones, emails, DOBs, private URLs from `before_json` / `after_json` (align with support-team scrub patterns).
5. Do not log raw passport share tokens or engine internal errors into graph audit.

---

## 9. Example records (illustrative football athlete)

Assume athlete id `a1111111-1111-1111-1111-111111111111` (demo-shaped).

### Attribute definitions (seed excerpt)

| domain | attribute_key | value_type | unit | default_visibility |
|--------|---------------|------------|------|--------------------|
| `physical_capacity` | `vertical_jump_in` | `number` | `in` | `support_team` |
| `movement_quality` | `cut_mechanics_note` | `text` | — | `coach_relevant` |
| `academic_life_stability` | `gpa_band` | `ordinal` | — | `athlete_and_guardian` |
| `opportunity_identity` | `proof_package_ready` | `boolean` | — | `share_safe_passport` |

### Observation

```json
{
  "athlete_id": "a1111111-1111-1111-1111-111111111111",
  "domain": "physical_capacity",
  "attribute_key": "vertical_jump_in",
  "visibility": "support_team",
  "source": "trainer",
  "value_number": 32.5,
  "unit": "in",
  "observed_at": "2026-07-01T16:00:00Z",
  "recorded_by_label": "Trainer Demo"
}
```

### Domain goal + barrier

```json
{
  "domain": "physical_capacity",
  "title": "Hold 32\"+ vertical into season",
  "status": "active",
  "visibility": "support_team",
  "target_value_number": 32
}
```

```json
{
  "domain": "academic_life_stability",
  "title": "Transcript request pending",
  "status": "open",
  "visibility": "athlete_and_guardian"
}
```

### Evidence + engagement

```json
{
  "kind": "metric",
  "title": "Vertical jump session log",
  "visibility": "support_team",
  "source_entity_type": "movement_metrics",
  "confidence_score": 0.8,
  "approval_status": "draft"
}
```

```json
{
  "stage_key": "family_reviewed_board",
  "title": "Support-team review sheet printed",
  "visibility": "athlete_and_guardian",
  "observed_at": "2026-07-13T18:00:00Z",
  "source_entity_type": "recruiting_board_sessions"
}
```

### Action binding

Links an existing `autopilot_actions` row (e.g. recovery film review) to `recovery_availability` + active goal, visibility `support_team`.

---

## 10. API / service extension points (future implementation)

**Do not implement in this design pass.** Documented for the later Phase 4 schema+service prompt.

| Extension | Path | Change shape |
|-----------|------|--------------|
| Schema module | `src/db/schema/athlete-graph.ts` + export from `index.ts` | Additive only |
| Migrations | `src/db/migrations/0015_*.sql` … | See migration plan |
| Context assembly | `src/lib/athlete-graph/build-athlete-context.ts` | **Opt-in** nested `domains` / `observations` — do not break existing `AthleteGraphContext` consumers without versioning |
| Bundle | `src/lib/athlete-graph/get-athlete-graph.ts` | Optional progressive summary counts |
| Snapshot | `src/lib/athlete-graph/create-graph-snapshot.ts` | May include domain rollup keys under new `snapshot_version` |
| Visibility filter | `src/lib/athlete-graph/visibility-filter.ts` (**new**) | Deny-by-default allowlist |
| CRUD services | `src/lib/athlete-graph/{observations,goals,evidence,enrichment,stakeholders}.ts` (**new**) | Validate enums; write audit |
| Tests | `src/lib/athlete-graph/*.test.ts` | Visibility + archive + no duplicate action creation |
| Seed | `src/db/seed/` attribute catalog for football | |
| HTTP API | No dedicated public `/api/athlete-graph` until a later prompt | Prefer server-side services + existing action patterns |

### Consumers that must not silently change contracts

- `/dashboard` Command Center
- Orchestration / agents (`athleteGraph` context)
- Passport `build-passport-context`
- Demo readiness checks

Additive fields are fine behind optional properties or a parallel `getAthleteGraphProgressive` helper.

---

## 11. Capability coverage map

| Required capability | Backing |
|---------------------|---------|
| Attribute definitions | `athlete_graph_attribute_definitions` |
| Athlete observations | `athlete_observations` |
| Evidence | `athlete_graph_evidence` (+ optional passport proof cards) |
| Goals | `athlete_domain_goals` (+ legacy profile jsonb untouched) |
| Actions | `autopilot_actions` + `athlete_graph_action_bindings` |
| Barriers | `athlete_domain_barriers` |
| Assessments | Existing assessment tables + `athlete_domain_assessment_links` |
| Trends | `athlete_domain_trends` |
| Visibility | `athlete_data_visibility` on rows + filter service |
| Stakeholder relationships | `athlete_stakeholder_links` (+ `guardians`) |
| Progressive profile requests | `athlete_profile_enrichment_requests` |
| Engagement evidence | `athlete_engagement_evidence` |
| Auditability | `athlete_graph_audit_events` (+ existing `review_events`) |

---

## 12. Explicit non-goals

- Apply schema or generate migration SQL in this pass
- Application / UI / API implementation in this pass
- Auth stack replacement
- Second action system replacing `autopilot_actions`
- Overloading `passport_visibility` with journey scopes
- Graph database (Neo4j etc.), new ORM, or new state-management framework
- Automated email / SMS / recruiting outreach
- Public exposure of private graph / raw `graph_json` on share links
- Fictional live engagement metrics or outcome guarantees
- Rename/move working modules or folder cleanliness reorg
- Merging ecosystem `DATA_FLOW_NODES` with these eight capability domains
- Destructive rewrite of `athlete_profiles.goals`
- Changing football-contact-engine ranking/matching or external-engine contracts

---

## 13. Cross-references

- Visibility, allowlists, privacy enforcement → [`ATHLETE_DATA_VISIBILITY_MATRIX.md`](./ATHLETE_DATA_VISIBILITY_MATRIX.md)
- Migration order, backfill, rollback → [`ATHLETE_GRAPH_MIGRATION_PLAN.md`](./ATHLETE_GRAPH_MIGRATION_PLAN.md)
- Phase tracking → [`FOOTBALL_BETA_EXECUTION_STATUS.md`](./FOOTBALL_BETA_EXECUTION_STATUS.md) (Phase 4: design-complete vs schema-applied are distinct)

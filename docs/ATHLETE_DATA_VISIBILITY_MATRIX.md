# Athlete Data Visibility Matrix

**Status:** Technical design only — **not applied**  
**Related:** [`ATHLETE_GRAPH_DATA_MODEL.md`](./ATHLETE_GRAPH_DATA_MODEL.md), [`ATHLETE_GRAPH_MIGRATION_PLAN.md`](./ATHLETE_GRAPH_MIGRATION_PLAN.md)  
**Authority:** [`SAFETY_AND_TRUST_RULES.md`](./SAFETY_AND_TRUST_RULES.md), [`FOOTBALL_BETA_DEVELOPMENT_RULES.md`](./FOOTBALL_BETA_DEVELOPMENT_RULES.md)

This matrix governs the progressive Athlete Graph layer (`athlete_data_visibility`). It does **not** replace or widen `passport_visibility` (`internal` \| `private_share` \| `public_demo`).

---

## 1. Visibility scopes

| Scope | Meaning | Default use |
|-------|---------|-------------|
| `athlete_private` | Only the athlete (and operator break-glass) | Highly personal notes; raw draft self-report |
| `athlete_and_guardian` | Athlete + linked guardians | Academics, family logistics, youth-sensitive barriers |
| `support_team` | Athlete + guardians + active trainer/coach/operator links with support scopes | Normal training/recruiting prep working set |
| `coach_relevant` | Safe for coach/staff review without full private life detail | Movement notes, session focus, sport skill |
| `share_safe_passport` | Explicitly approved for passport / share surfaces | Promoted proof only — never raw graph dumps |
| `operator_only` | Internal operator / admin tooling | Seed notes, import diagnostics, internal flags |

### Hierarchy (read include — expand, never shrink)

When evaluating “may this audience see this row?”, use **exact scope match against the audience’s allowlist**, not a free numeric ladder. For convenience, audiences are granted **sets** of scopes (section 3). Do not treat `coach_relevant` as automatically including `athlete_private`.

**Promotion rule (one-way):**

`athlete_private` / `operator_only` → (explicit copy or visibility_change + audit) → `athlete_and_guardian` / `support_team` / `coach_relevant` → (approval + optional passport proof card) → `share_safe_passport`

Promotion never happens implicitly because a surface “looked public.”

---

## 2. Mapping to existing roles and audiences

### DB / schema (today)

| Existing concept | Values | Relationship to graph scopes |
|------------------|--------|------------------------------|
| `users.role` (`user_role`) | `athlete` \| `guardian` \| `admin` | Coarse identity; **not** HTTP-enforced today |
| `guardians` | athlete↔guardian edge | Maps to guardian audience; prefer link via `athlete_stakeholder_links.guardian_id` |
| `passport_visibility` | `internal` \| `private_share` \| `public_demo` | Share surface only; graph row must be `share_safe_passport` **and** approved before inclusion |
| `share_link_audience` | `parent` \| `coach` \| `recruiter` \| `sponsor` \| `operator` \| `demo` | Receive only passport-safe projections — never full graph |
| `notification_audience` | `athlete` \| `parent` \| `operator` \| `coach` \| `sponsor` | Draft notifications may mention titles allowed for that audience’s scope set |
| Support-team scrub | printable discussion sheet | May show `coach_relevant` + scrubbed `support_team`; never phones/parent DOB/`athlete_private` |

### Stakeholder roles (new links)

| `stakeholder_role` | Typical read scopes | Typical write scopes |
|--------------------|---------------------|----------------------|
| `guardian` | `athlete_and_guardian`, `support_team`, `coach_relevant`, `share_safe_passport` | `athlete_and_guardian`, `support_team` (observations/enrichment responses) |
| `coach` | `coach_relevant`, `share_safe_passport`, optionally `support_team` if granted | `coach_relevant` |
| `trainer` | `support_team`, `coach_relevant`, `share_safe_passport` | `support_team`, `coach_relevant` |
| `operator` | All scopes including `operator_only` | All scopes (still audited) |
| `other` | Explicit per-link `can_read_scopes` only | Explicit `can_write_scopes` only |

Athlete identity (linked `users.role = athlete` for the athlete’s own `user_id`) reads all scopes **except** other athletes’ data; still cannot read other athletes. Operators using demo athlete wiring must not treat demo as production multi-tenant auth.

---

## 3. Audience allowlists (who may read which scopes)

| Audience | Read allowlist | Notes |
|----------|----------------|-------|
| Athlete (self) | all except may hide `operator_only` in UX | Operator_only remains accessible only via operator tooling |
| Guardian (active link) | `athlete_and_guardian`, `support_team`, `coach_relevant`, `share_safe_passport` | Not `athlete_private` or `operator_only` unless break-glass |
| Coach (active link) | `coach_relevant`, `share_safe_passport` (+ `support_team` if in `can_read_scopes`) | No academic private barriers by default |
| Trainer (active link) | `support_team`, `coach_relevant`, `share_safe_passport` | |
| Operator / admin | all | Every sensitive read may emit `read_sensitive` audit |
| Passport share (parent/coach/recruiter/sponsor/demo) | **only** content derived from rows with `share_safe_passport` + approved + passport pipeline | Never raw Athlete Graph JSON |
| Public lead magnet / Recruiter Map fiction | none of private progressive graph | Public surfaces stay mock/public institutional only |
| Recruiting Board package | recruiting session data as today; graph citations only if visibility ⊆ board’s scrubbed allowlist | No import of `athlete_private` into safe drafts |
| Support-team review sheet | `coach_relevant` + scrubbed `support_team` | Reuse private-detail scrub; no phone/email/parent intake fields |
| GTM / investor surfaces | none, or approved GTM evidence only | Do not dump athletic private observations |

---

## 4. Entity × scope guidance (default write + allowed audiences)

Legend: **W** = typical default at create; audiences list who may **read**.

| Entity | Typical default visibility (W) | Athlete | Guardian | Coach | Trainer | Operator | Passport share |
|--------|--------------------------------|---------|----------|-------|---------|----------|----------------|
| `athlete_graph_attribute_definitions` | N/A (catalog) | yes | yes | yes | yes | yes | labels only if needed |
| `athlete_observations` | def’s `default_visibility` | per row | if in allowlist | if coach scopes | if support/coach | always | only if `share_safe_passport` |
| `athlete_graph_evidence` | `support_team` | per row | per allowlist | per allowlist | per allowlist | always | only approved `share_safe_passport` |
| `athlete_domain_goals` | `support_team` | yes | usually | if coach_relevant+ | yes | yes | rare; only promoted titles |
| `athlete_domain_barriers` | `athlete_and_guardian` (academics/mindset) or `support_team` | yes | yes | only if coach_relevant | support/coach | yes | **never** by default |
| `athlete_graph_action_bindings` | `support_team` | yes | usually | if coach | yes | yes | no (actions stay internal unless separately shared) |
| `athlete_domain_assessment_links` | `support_team` / `coach_relevant` | yes | usually | often | often | yes | via passport report path only |
| `athlete_domain_trends` | same as underlying attributes’ max privacy or `support_team` | yes | per allowlist | per allowlist | per allowlist | yes | only if share_safe |
| `athlete_stakeholder_links` | treat link metadata as `operator_only` / `athlete_and_guardian` | own links | own link | limited | limited | yes | no |
| `athlete_profile_enrichment_requests` | `support_team` | yes | yes | no by default | yes | yes | no |
| `athlete_engagement_evidence` | `athlete_and_guardian` or `support_team` | yes | yes | if coach_relevant | yes | yes | only factual share-safe stages |
| `athlete_graph_audit_events` | effective `operator_only` | summary only (optional) | no | no | no | yes | no |

Domain defaults when creating observations without explicit visibility:

| Domain | Suggested default visibility |
|--------|------------------------------|
| `physical_capacity` | `support_team` |
| `movement_quality` | `coach_relevant` |
| `game_processing` | `coach_relevant` |
| `sport_skill_iq` | `coach_relevant` |
| `recovery_availability` | `support_team` |
| `mindset_behavior` | `athlete_and_guardian` |
| `academic_life_stability` | `athlete_and_guardian` |
| `opportunity_identity` | `support_team` (promote subsets to `share_safe_passport`) |

---

## 5. Write allowlists

| Actor | May create/update | May change visibility | May archive |
|-------|-------------------|----------------------|-------------|
| Athlete | Own observations/goals/barriers within non-`operator_only`; enrichment responses | Upward promotion to guardian/support/coach with confirmation; **not** to `share_safe_passport` without review gate | Own drafts |
| Guardian | Enrichment responses; limited observations (`athlete_and_guardian` / `support_team`) | Same family scopes | Own entries |
| Coach | `coach_relevant` observations/notes | Within coach scopes | Own entries |
| Trainer | `support_team` / `coach_relevant` | Within trainer scopes | Own entries |
| Operator | All | All (audited) | All soft-archive |
| System import | Observations/evidence with `source = imported` | Keep ≤ source sensitivity | N/A |

**Passport gate:** Setting `visibility = share_safe_passport` requires:

1. Explicit actor permission (operator or athlete+guardian confirmation), and  
2. `approval_status = approved` on evidence (or equivalent review_event), and  
3. Prefer linking/promoting via `passport_proof_cards` rather than shipping raw observation rows on share pages.

---

## 6. Privacy enforcement rules

### Deny by default

All progressive graph readers must filter:

```
visibility IN audience.can_read_scopes
AND archived_at IS NULL
AND athlete_id = authorizedAthleteId
```

Missing audience context → treat as **public/anonymous** → **no progressive rows** (empty set). Do not fall back to “show everything for demo” without an explicit demo audience profile that still excludes `athlete_private` / `operator_only`.

### Hard bans

1. No raw `athlete_graph_snapshots.graph_json` or progressive observation dumps on passport share links (already required by safety rules).
2. No `athlete_private`, `operator_only`, or academic/mindset barriers on public pages, Recruiter Map, or lead magnets.
3. No automated outreach using private graph fields.
4. No scraping/storing private minor contact info into graph evidence URIs.
5. Support-team printable sheets: scrub phone/email/parent DOB-ish text (existing scrub helpers).
6. Do not present imported or demo data as live traction metrics.
7. Medical claims forbidden — recovery/movement notes are **organization / readiness** language only.

### Passport vs graph visibility (do not conflate)

| Intent | Use |
|--------|-----|
| Internal passport draft workspace | `passport_visibility = internal` |
| Private token share | `passport_visibility = private_share` + only approved proof |
| Public demo passport | `passport_visibility = public_demo` |
| Graph working data | `athlete_data_visibility` on progressive rows |
| Graph → passport content | Only rows with `share_safe_passport` promoted into proof cards / reports |

### Youth / guardian

- Prefer `athlete_and_guardian` for academics and life stability.
- Guardian links should exist in `guardians` and optionally `athlete_stakeholder_links`.
- Auth remains flag/env today: **design allowlists now**; enforce in services when multi-user sessions land. Do **not** replace auth stacks in Phase 4.

---

## 7. Data-access allowlists by surface

Service-level contracts for future `visibility-filter` helper.

### 7.1 Command Center (`/dashboard`, `getAthleteGraph`)

- **Audience:** operator / demo athlete context (today `DEMO_ATHLETE_ID`).
- **Read:** for demo operator path → all scopes for the demo athlete; still do not expose graph JSON on any public health endpoint.
- **Write:** env-gated mutations only (`ENABLE_DEMO_MUTATIONS` etc.).
- **Must not:** change existing bundle shape without opt-in progressive section.

### 7.2 Support-team review sheet

- **Read scopes:** `coach_relevant`, scrubbed `support_team`, `share_safe_passport` titles.
- **Exclude:** `athlete_private`, `operator_only`, unscrubbed contact fields, raw evidence URIs that leak PII.
- **Write:** none (read-only Phase 8a pattern).

### 7.3 Passport share (`get-passport-by-share-token` and kin)

- **Read:** published passport + proof cards already filtered by `passport_visibility` and approval.
- **Progressive graph:** include **only** content already promoted to proof/report with graph visibility `share_safe_passport`.
- **Exclude:** observations, barriers, audit, enrichment queues, operator notes.

### 7.4 Recruiting Board

- **Primary data:** session package tables (unchanged).
- **Graph:** optional citations via evidence with visibility ∈ {`support_team`,`coach_relevant`,`share_safe_passport`} after scrub for draft-safe fields.
- **Exclude:** `athlete_private`, `operator_only`, academic barriers from email/SMS drafts (draft-only still; no auto-send).

### 7.5 Demo / walkthrough / investor

- Use labeled demo data.
- Prefer `share_safe_passport` / marketing mocks.
- Investor packages use GTM/pilot evidence — not private progressive observations.

### 7.6 Health / public APIs

- Existing rule: do not expose `"athleteGraph"` raw JSON on `/api/healthz` (already asserted in tests).
- Progressive tables must not appear on unauthenticated public endpoints.

---

## 8. Enforcement implementation sketch (future)

Not applied in this pass.

1. `assertAthleteAccess(actor, athleteId)` — when auth exists; today demo constant.
2. `filterByVisibility<T>(rows, audienceScopes)` — pure helper, heavily tested.
3. `promoteToShareSafe(evidenceId, reviewer)` — sets visibility + approval + audit + optional proof card.
4. All progressive services call filter on read and write audit on mutation.
5. Fail closed on unknown audience.

---

## 9. Explicit non-goals

- Implementing middleware auth or replacing authentication
- Changing `passport_visibility` enum values to include journey scopes
- Making Recruiter Map or lead magnets consume private graph
- Weakening draft-only / safety gates
- Shipping fictional engagement counters as “live”
- Expanding support-team sheet into messaging or parent accounts in this design

---

## 10. Cross-references

- Entity columns and enums → [`ATHLETE_GRAPH_DATA_MODEL.md`](./ATHLETE_GRAPH_DATA_MODEL.md)
- Migration / backfill visibility choices → [`ATHLETE_GRAPH_MIGRATION_PLAN.md`](./ATHLETE_GRAPH_MIGRATION_PLAN.md)

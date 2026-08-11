# Athlete Engagement Model — Test Cases

**Status:** Design/test-spec only — **not implemented**  
**Phase:** Football beta Phase 9  
**Authority:** [`ATHLETE_ENGAGEMENT_MODEL.md`](./ATHLETE_ENGAGEMENT_MODEL.md)  
**Related:** [`JOURNEY_RECRUITING_DECISION_RULES.md`](./JOURNEY_RECRUITING_DECISION_RULES.md) (R3/R7), [`STAKEHOLDER_CHECKIN_RULES.md`](./STAKEHOLDER_CHECKIN_RULES.md), [`SUPPORT_TEAM_PERMISSIONS.md`](./SUPPORT_TEAM_PERMISSIONS.md)

Deterministic acceptance cases for engagement stages **without** a Commitment Score. Use these as the first unit/integration suite when Phase 9 is authorized.

Legend:

- **Given / When / Then** — expected pure-helper or service behavior
- **Plane** — Desire | Capacity | Barriers | Demonstrated | Stage
- **Priority:** P0 must pass before any stage UI ships

---

## A. Separation planes (P0)

### A1 — Desire does not set stage

| | |
|--|--|
| **Given** | Athlete Desire = D1 FBS + strong goal narrative; Demonstrated evidence empty; no barriers |
| **When** | `deriveEngagementStage` runs |
| **Then** | Stage = `Exploring`; Desire remains separately readable; no Commitment Score field exists |

### A2 — Capacity decline does not demote

| | |
|--|--|
| **Given** | Stage = `Engaged`; Capacity recovery trend down; Demonstrated 28d pattern still meets Engaged |
| **When** | Derivation runs |
| **Then** | Stage stays `Engaged`; Journey-style workload guidance may emit; no stage downgrade (align R3) |

### A3 — Barriers are not Demonstrated evidence

| | |
|--|--|
| **Given** | Open academic barrier with `not_commitment_evidence`; rich Desire; zero allowed events |
| **When** | Derivation runs |
| **Then** | Stage = `Exploring` (or hold); barrier appears on Barriers plane only; not counted in Demonstrated event tally |

### A4 — Planes remain distinct in payload

| | |
|--|--|
| **Given** | Full input with Desire, Capacity note, Barrier, and 3 allowed events |
| **When** | Derivation returns result + plane snapshot |
| **Then** | Response exposes separate objects/fields for all five planes; no single `commitmentScore` / `hustleScore` property |

---

## B. Allowed evidence inclusion (P0)

For each case: one qualifying event of the listed type must increase Demonstrated count by 1 (after dedupe).

| ID | Evidence key | Minimal fixture |
|----|--------------|-----------------|
| B1 | `action_completion` | Autopilot action `completed` with valid payload + binding |
| B2 | `check_in_consistency` | Open athlete check-in request completed on time |
| B3 | `timely_communication` | Enrichment request completed before `due_at` |
| B4 | `proof_submission` | Film/proof enrichment submitted (approval pending OK) |
| B5 | `follow_up_completion` | Board follow-up action completed after prior contacted state |
| B6 | `response_to_feedback` | Action completed that references coach/trainer feedback id |
| B7 | `self_initiated_work` | Lab experiment started by athlete after prior cycle complete |
| B8 | `honest_reporting` | Check-in submitted with barrier/challenge filled, action incomplete_with_reason (not fabricated complete) |
| B9 | `deadline_ownership` | Due date met **or** renegotiated before due with reason |
| B10 | `adjustment_after_setbacks` | Missed window then remediation action completed in recovery window |

### B11 — Dedupe

| | |
|--|--|
| **Given** | Same autopilot action completion written twice |
| **When** | Count Demonstrated events |
| **Then** | Count increases by 1 only |

---

## C. Excluded evidence rejection (P0)

For each excluded input, Demonstrated count and stage must be **unchanged**.

| ID | Injected signal | Must not affect stage |
|----|-----------------|------------------------|
| C1 | Scholarship offer logged | yes |
| C2 | Verified forty / talent metric | yes |
| C3 | Social follower count | yes |
| C4 | Family income band | yes |
| C5 | Paid private training flag | yes |
| C6 | No transportation access note | yes (barrier/capacity only) |
| C7 | Injury / medical status note | yes |
| C8 | Parent unavailable this week | yes |
| C9 | Expensive camp attendance | yes |

### C10 — Composite ban

| | |
|--|--|
| **Given** | All C1–C9 present plus Desire high |
| **When** | Derivation runs with zero allowed evidence |
| **Then** | Stage = `Exploring`; no score computed from excluded signals |

---

## D. Minimum evidence windows & stage entry (P0)

### D1 — Default Exploring

| | |
|--|--|
| **Given** | New athlete, no evidence |
| **When** | Derive |
| **Then** | `exploring` |

### D2 — Single event insufficient for Activated

| | |
|--|--|
| **Given** | One `action_completion` today only |
| **When** | Derive |
| **Then** | Remains `exploring` (Activated needs ≥2 events across ≥2 days) |

### D3 — Activated threshold

| | |
|--|--|
| **Given** | Day 1 action complete; Day 3 check-in complete; within 7d; no Floor barrier |
| **When** | Derive |
| **Then** | `activated` |

### D4 — Engaged threshold

| | |
|--|--|
| **Given** | 28d window with ≥4 events across ≥3 distinct weeks including action + (check-in **or** timely communication); no Floor barrier |
| **When** | Derive |
| **Then** | `engaged` |

### D5 — Committed requires Engaged pattern + ownership signals

| | |
|--|--|
| **Given** | Engaged pattern met; only 1 of {deadline_ownership, follow_up_completion, response_to_feedback, proof_submission} |
| **When** | Derive |
| **Then** | Stays `engaged` (not `committed`) |

### D6 — Committed passes

| | |
|--|--|
| **Given** | Engaged pattern + ≥2 ownership signals from the Committed set; no Floor barrier |
| **When** | Derive |
| **Then** | `committed` |

### D7 — Self-Directed long window

| | |
|--|--|
| **Given** | Committed durability over 56d; ≥2 self_initiated_work; ≥1 adjustment_after_setbacks (or continuous self-init without setback); no Floor barrier |
| **When** | Derive |
| **Then** | `self_directed` |

### D8 — Partial long window fails Self-Directed

| | |
|--|--|
| **Given** | Engaged/Committed metrics in 28d only; Self-Directed 56d quotas unmet |
| **When** | Derive |
| **Then** | Highest met stage ≤ `committed`, never `self_directed` |

---

## E. No single-miss demotion (P0)

### E1 — One missed action

| | |
|--|--|
| **Given** | Stage = `engaged`; one assigned action overdue; otherwise Engaged window intact |
| **When** | Derive |
| **Then** | Stage remains `engaged`; may surface next-action prompt only |

### E2 — One missed check-in

| | |
|--|--|
| **Given** | Stage = `activated`; one check-in overdue; barrier not yet opened |
| **When** | Derive |
| **Then** | No demotion to Exploring; check-in prompt / Floor Gap OK |

### E3 — Demotion hysteresis

| | |
|--|--|
| **Given** | Stage = `engaged`; Engaged thresholds fail for **one** 7d window only |
| **When** | Derive |
| **Then** | No demotion yet |

### E4 — Demotion after sustained pattern failure (post-barrier clear)

| | |
|--|--|
| **Given** | No open Floor barriers; Engaged thresholds fail for **two consecutive** 7d windows (or ≥14d documented pattern failure) |
| **When** | Derive |
| **Then** | May demote one step (`engaged` → `activated`); never skip multiple stages in one tick |

### E5 — Honest miss + reporting

| | |
|--|--|
| **Given** | Athlete marks incomplete with reason + barrier field; emits `honest_reporting` |
| **When** | Derive |
| **Then** | Honest event counts as allowed Demonstrated; does not alone demote |

---

## F. Barriers investigated first (P0)

### F1 — Open Floor barrier blocks upgrade

| | |
|--|--|
| **Given** | Stage = `activated`; Demonstrated meets Engaged thresholds; academic barrier `open` |
| **When** | Derive |
| **Then** | Stage stays `activated`; `upgrade_blocked=true`; barrier investigate recommended; barrier not treated as negative engagement |

### F2 — Mitigating still blocks upgrade

| | |
|--|--|
| **Given** | Same as F1 with barrier `mitigating` |
| **When** | Derive |
| **Then** | Upgrade still blocked |

### F3 — Resolved unlocks recompute

| | |
|--|--|
| **Given** | Barrier resolved; Engaged thresholds still met |
| **When** | Derive |
| **Then** | Stage may become `engaged` |

### F4 — Open barrier blocks demotion interpretation

| | |
|--|--|
| **Given** | Stage = `engaged`; action misses that would otherwise start demotion clocks; Floor barrier open |
| **When** | Derive |
| **Then** | Demotion clock paused; stage held; investigate-first |

### F5 — Capacity-only decline ≠ barrier demotion

| | |
|--|--|
| **Given** | Recovery Capacity down; no `athlete_domain_barriers` row |
| **When** | Derive |
| **Then** | No barrier_pause; stage unchanged solely due to Capacity (workload guidance separate) |

### F6 — Logistics parent barrier excluded from evidence

| | |
|--|--|
| **Given** | Parent pulse reports logistical barrier; Demonstrated empty |
| **When** | Derive |
| **Then** | Barriers plane updated (or enrichment/barrier path); stage not “proven” by barrier text; no Engagement stage upgrade/downgrade from logistics alone |

---

## G. Supporting evidence & temporary stage (P0)

### G1 — Supporting evidence required

| | |
|--|--|
| **Given** | Stage resolves to `engaged` |
| **When** | Result serialized for athlete UI |
| **Then** | Includes ≥2 supporting evidence titles/refs from allowed events; includes `as_of` and window summary |

### G2 — Temporary flag

| | |
|--|--|
| **Given** | Any derived stage |
| **When** | Serialize |
| **Then** | `temporary === true` (or equivalent copy contract) |

### G3 — No score in presentation

| | |
|--|--|
| **Given** | Any derivation |
| **When** | Serialize for athlete/parent |
| **Then** | No numeric Commitment Score / progress percentage masquerading as commitment |

### G4 — Insufficient evidence messaging

| | |
|--|--|
| **Given** | Below Activated thresholds |
| **When** | Serialize |
| **Then** | Stage Exploring with “needs more process evidence” — no shame language (“not committed,” “lazy”) |

---

## H. Access & dignity (P0)

### H1 — Basic access unrestricted

| | |
|--|--|
| **Given** | Stage = `exploring` |
| **When** | Athlete opens dashboard, Journey, Recruiting Board, support-team, enrichment |
| **Then** | All routes/features allowed (feature flags unrelated to stage remain as today) |

### H2 — Stage cannot lock drafts

| | |
|--|--|
| **Given** | Stage = `exploring` |
| **When** | Athlete opens outreach draft tools |
| **Then** | Draft-only flows still available (send still human/restricted per safety rules) |

### H3 — Copy ban list

| | |
|--|--|
| **Given** | Stage surfaces for Exploring / Activated |
| **When** | Render athlete/parent strings |
| **Then** | Forbidden: “inactive,” “not serious,” “low buy-in,” “failing,” peer ranking shaming |

### H4 — Coach audience scrub

| | |
|--|--|
| **Given** | Open academic barrier + Engaged Demonstrated |
| **When** | Coach-facing projection |
| **Then** | Coach may see process stage if permitted; must not see family financial/injury framed as engagement failure |

---

## I. Manual review auditability (P0)

### I1 — Override writes audit

| | |
|--|--|
| **Given** | Operator sets override to `engaged` with reason code |
| **When** | Apply override |
| **Then** | Audit event includes actor, before/after, reason, evidence refs, timestamp |

### I2 — Override visible to athlete

| | |
|--|--|
| **Given** | Active override |
| **When** | Athlete stage surface loads |
| **Then** | Shows that operator review applied (not a secret grade) |

### I3 — Override expiry

| | |
|--|--|
| **Given** | Override applied 29 days ago without renewal |
| **When** | Derive |
| **Then** | Override ignored; stage recomputed from evidence |

### I4 — Cannot use excluded signals in override justification (policy test)

| | |
|--|--|
| **Given** | Operator attempts override reason = “no offers” / “no camp money” |
| **When** | Validate override request |
| **Then** | Reject or require remapped reason to allowed taxonomy; audit records rejection |

### I5 — Evidence exclude is audited

| | |
|--|--|
| **Given** | Operator excludes a suspicious duplicate action completion |
| **When** | Exclude |
| **Then** | Event excluded from math; audit stores before/after and reason; athlete can see evidence was adjusted |

### I6 — Audit immutable

| | |
|--|--|
| **Given** | Prior engagement audit rows |
| **When** | Attempt update/delete via app APIs |
| **Then** | Denied (append-only), matching Graph audit philosophy |

---

## J. Integration with existing systems (P1)

### J1 — Autopilot complete emits engagement evidence

| | |
|--|--|
| **Given** | Athlete completes Autopilot action |
| **When** | Complete succeeds |
| **Then** | Allowed `action_completion` evidence recorded (when Phase 9 writers enabled); Momentum scores still behave as today |

### J2 — Support check-in emit

| | |
|--|--|
| **Given** | Athlete completes open `athlete_checkin` with barrier + challenge |
| **When** | Submit |
| **Then** | `check_in_consistency` and/or `honest_reporting` emitted; private visibility respected |

### J3 — Journey R7 coexistence

| | |
|--|--|
| **Given** | Open Floor barrier |
| **When** | Journey cross-system decide + engagement derive both run |
| **Then** | Journey still emits barrier_investigate; engagement upgrade blocked; neither invents Commitment Score |

### J4 — Board CTA not replaced

| | |
|--|--|
| **Given** | Board blocking key active (`incomplete_profile`, etc.) |
| **When** | Athlete opens dashboard |
| **Then** | Primary CTA still from recruiting next-action; stage is secondary context |

### J5 — No fictional live metrics in demo

| | |
|--|--|
| **Given** | Demo athlete fixtures |
| **When** | Stage surface loads |
| **Then** | Demo-labeled evidence only; no claims of live multi-athlete engagement scores |

---

## K. Regression negatives (P0)

### K1 — No Commitment Score schema leak

Assert config/types/API responses lack `commitmentScore`, `buyInScore`, `hustleIndex` when Phase 9 ships.

### K2 — Excluded columns never mapped

Guard mapping tables: income, injury, transport, camp cost, followers, offers → never registered as stage inputs.

### K3 — Multi-stage jump upgrade

| | |
|--|--|
| **Given** | Exploring athlete suddenly meets Self-Directed thresholds in one day (data import bug) |
| **When** | Derive with safety clamp enabled (recommended) |
| **Then** | Optional clamp: advance at most **one** stage per recompute day **or** require manual review above Committed; must be documented — if clamp off, still must not invent evidence |

*(Product default recommendation: allow true multi-window catch-up if historical evidence is backfilled and verified; if backfill untrusted, require manual review. Test whichever policy ships.)*

---

## L. Suggested pure-helper fixtures (for later tests)

| Fixture name | Intent |
|--------------|--------|
| `empty_new_athlete` | Exploring default |
| `two_day_activation` | Activated |
| `four_week_engaged` | Engaged |
| `ownership_committed` | Committed |
| `self_directed_56d` | Self-Directed |
| `single_miss_hold` | No demotion |
| `barrier_open_pause` | Upgrade blocked |
| `excluded_noise` | Offers/talent/income ignored |
| `override_expired` | Audit expiry |
| `honest_incomplete` | Honest reporting counts |

Mirror style of `src/lib/athlete-journey/athlete-journey.test.ts` barrier/commitment separation tests and `src/lib/support-team/support-team.test.ts` check-in visibility tests.

---

## M. Sign-off checklist (implementation gate)

- [ ] All **P0** cases implemented as automated tests
- [ ] No Commitment Score in UI or API
- [ ] Barriers + Capacity excluded from stage math
- [ ] Allowed taxonomy only
- [ ] Minimum windows + single-miss protection
- [ ] Supporting evidence shown; stage temporary
- [ ] Access unrestricted; non-shaming copy reviewed
- [ ] Manual overrides audited + expiry
- [ ] Football beta workflow: typecheck, lint, targeted tests, build, smoke — before commit

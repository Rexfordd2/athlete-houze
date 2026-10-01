# Pilot synthesis template

**Classification:** Internal cohort synthesis  
**Fill after:** 5–10 guided sessions (or earlier if Gate D/E triggers)  
**Inputs:** Completed scorecards + [deidentified-session-log.csv](./deidentified-session-log.csv)  
**Ignore:** DEMO-ONLY rows when computing real thresholds

Do not paste real participant information into this file.

---

## Cohort snapshot

| Field | Value |
|-------|-------|
| Synthesis date | |
| Real sessions completed (exclude DEMO-ONLY) | / 10 |
| Age-band mix (13–17 / 18+) | |
| Guardian participation rate (13–17) | |
| Journey completion count | |
| Next-three-actions “yes” count | |
| Clarity improved count | |
| Continuation interest ≥ 4 count | |
| Paid-service interest ≥ 4 count | |
| Privacy incidents | must be 0 |
| False claim incidents | must be 0 |

---

## Strongest customer problem (one sentence)

What problem showed up most consistently across sessions?

> _

Secondary problems (optional):

> _

---

## Surface value ranking

Rank by how often each was named highest-value (exclude DEMO-ONLY):

1. _
2. _
3. _

Least-useful patterns:

> _

---

## Confusion and trust patterns

Primary confusion categories observed:

> _

Results families distrusted or needed explained:

> _

Privacy concern categories (non-zero only):

> _

Technical issue categories (non-zero only):

> _

---

## Customer-discovery themes

Summarize answers to the neutral interview set (themes only):

| Question theme | Pattern |
|----------------|---------|
| Problem before session | |
| Current workaround | |
| Pre-product confusion | |
| Clearest journey step | |
| Distrusted result | |
| Missing information | |
| Next-three-actions ability | |
| Return condition | |
| Prevention / blockers | |
| Paid-value outcome (no price) | |
| Other approvers needed | |

---

## Hypotheses under test

These are discovery hypotheses, not validated business claims.

### H1 — Families lack a clear recruiting organization system

| Element | Definition |
|---------|------------|
| Evidence required | Families describe disorganized current process; intake/board clarifies structure |
| Measurement | % naming “organization / next steps / connected journey” as core problem or highest value |
| Pass threshold | ≥ 6 of 10 sessions show organization/clarity as primary problem or highest value |
| Fail threshold | ≤ 3 of 10; families already have a clear system they trust |
| Interpretation | Pass → organization is a real wedge. Fail → problem framing may be wrong. |
| Next decision | Pass: keep organization framing. Fail: rework messaging (Gate D). |

### H2 — The Recruiting Board makes college-fit exploration easier to understand

| Element | Definition |
|---------|------------|
| Evidence required | Board usefulness ≥ 4 and college-fit comprehension ≥ 4 |
| Measurement | Count of sessions meeting both scores |
| Pass threshold | ≥ 7 of 10 |
| Fail threshold | ≤ 4 of 10, or board is frequently least-useful |
| Interpretation | Pass → board is a core teaching surface. Fail → board UX/explanation needs rework. |
| Next decision | Pass: keep board central. Fail: Gate D on board explanation. |

### H3 — The Portfolio Preview helps families identify missing proof

| Element | Definition |
|---------|------------|
| Evidence required | Portfolio usefulness ≥ 4 and missing-proof understanding ≥ 4 |
| Measurement | Count of sessions meeting both scores |
| Pass threshold | ≥ 7 of 10 |
| Fail threshold | ≤ 4 of 10 |
| Interpretation | Pass → missing-proof loop is valuable. Fail → preview confuses more than it helps. |
| Next decision | Pass: keep preview in journey. Fail: Gate D on preview teaching. |

### H4 — A guided session increases confidence and action clarity

| Element | Definition |
|---------|------------|
| Evidence required | After-confidence > before-confidence **or** next_actions_understood = yes with prior confusion |
| Measurement | Clarity-improved count; next-actions “yes” count |
| Pass threshold | ≥ 7 of 10 clarity improved **and** ≥ 8 of 10 next-actions understood |
| Fail threshold | ≤ 4 clarity improved, or ≤ 5 next-actions understood |
| Interpretation | Pass → guided human session creates measurable clarity. Fail → journey or facilitation insufficient. |
| Next decision | Pass: continue manual pilot / consider paid guided design. Fail: Gate D. |

### H5 — Families value the connected journey more than any isolated feature

| Element | Definition |
|---------|------------|
| Evidence required | Highest-value = `connected_journey` more often than any single surface, or family language emphasizes “whole path” |
| Measurement | Mode of highest_value_surface; qualitative theme count |
| Pass threshold | Connected journey is #1 or tied #1 in ≥ 5 of 10 |
| Fail threshold | One isolated feature dominates ≥ 7 of 10 and journey framing is rejected |
| Interpretation | Pass → sell/journey as system. Fail → wedge may be a single surface. |
| Next decision | Pass: keep funnel narrative. Fail: narrow offer around winning surface. |

### H6 — A meaningful percentage of participants want continued human-guided support

| Element | Definition |
|---------|------------|
| Evidence required | Continuation interest ≥ 4 |
| Measurement | Count of sessions with continuation ≥ 4 |
| Pass threshold | ≥ 6 of 10 |
| Fail threshold | ≤ 3 of 10 |
| Interpretation | Pass → human-guided support is demanded. Fail → self-serve or no-need signal. |
| Next decision | Pass: remain on Gate A or advance Gate B if paid interest also present. Fail: do not design paid guided offer yet. |

### H7 — Saved-profile demand is strong enough to justify resolving legal and technical gates

| Element | Definition |
|---------|------------|
| Evidence required | Requested capability = `saved_profile` with clear “return later / keep progress” rationale |
| Measurement | Count requesting saved profiles; qualitative insistence |
| Pass threshold | ≥ 6 of 10 request saved profiles as a blocker to return use |
| Fail threshold | ≤ 3 of 10; families accept session-only |
| Interpretation | Pass → legal/privacy activation sprint may be justified (Gate C). Fail → keep session-only longer. |
| Next decision | Pass only unlocks **planning** Gate C — not migrations, checkout, or saving. |

---

## Internal experimental thresholds

Label: **internal experimental thresholds — not validated business benchmarks.**

| Threshold | Target |
|-----------|--------|
| Guided journey completed | ≥ 8 of 10 |
| Can state next three actions | ≥ 8 of 10 |
| Report improved clarity | ≥ 7 of 10 |
| Request continued support or follow-up | ≥ 6 of 10 |
| Credible interest in a paid guided service (score ≥ 4, no price asked) | ≥ 5 of 10 |
| Privacy incidents | 0 |
| False recruiting, scholarship, partnership, or NIL claims | 0 |

Confidence and willingness-to-pay interest are **not** proof of recruiting outcomes.

---

## Hypothesis scorecard (fill after cohort)

| Hypothesis | Result (pass / fail / inconclusive) | Evidence summary (no PII) |
|------------|--------------------------------------|---------------------------|
| H1 | | |
| H2 | | |
| H3 | | |
| H4 | | |
| H5 | | |
| H6 | | |
| H7 | | |

---

## Gate recommendation

Choose one primary gate using [decision-gates.md](./decision-gates.md):

| Gate | Selected? | Why (one paragraph, no PII) |
|------|-----------|-----------------------------|
| A — Continue manual pilot | | |
| B — Design paid guided-service test | | |
| C — Begin legal/privacy activation sprint | | |
| D — Rework core journey | | |
| E — Stop or narrow pilot | | |

Primary recommendation: _

---

## Retain

```text
Next action: RUN 5–10 REAL GUIDED SESSIONS
Public feature development: PAUSED
Paid offer: NOT VALIDATED
Public pricing: NOT APPROVED
Checkout: NOT ACTIVATED
Saved profiles: BLOCKED
Public testimonials: BLOCKED PENDING APPROVED RELEASES
NIL Base: NOT THE CURRENT PHASE
Athlete Houze full platform complete: NO
```

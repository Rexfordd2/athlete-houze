# Session scorecard — Founding Athlete Pilot

**Classification:** Internal per-session measurement  
**Use:** One scorecard per guided session, completed by the facilitator immediately after the call  
**Store:** De-identified codes only in [deidentified-session-log.csv](./deidentified-session-log.csv)  
**Do not store:** Names, emails, phones, schools, intake values, portfolio outputs, or match results

Confidence and willingness scores measure **perceived clarity and interest**, not recruiting outcomes, scholarships, or NIL results.

---

## Session identity (de-identified)

| Field | Value |
|-------|-------|
| Session code | `FAP-YYYYMMDD-##` (example: `FAP-20260809-01`) |
| Session date | YYYY-MM-DD |
| Age band | `under_13_redirect` / `13_17` / `18_plus` / `unknown_stopped` |
| Participant type | `guardian_and_athlete` / `guardian_only` / `adult_athlete` / `coach_observer_no_athlete_data` |
| Facilitator notes code | Short code only (e.g. `CONF-BOARD`, `GAP-FILM`) — no free-form biography |

If age band is under 13: stop athlete intake, do not complete product journey scoring, log redirect only.

---

## Scale anchors

### Journey completion (`journey_completed`)

| Value | Anchor |
|-------|--------|
| `yes` | Family completed the seven-step guided sequence end-to-end |
| `partial` | Started journey; missed one or more required steps |
| `no` | Did not meaningfully enter the product journey |

### Duration band (`duration_band`)

| Value | Anchor |
|-------|--------|
| `under_30` | Under 30 minutes |
| `30_45` | 30–45 minutes |
| `45_60` | 45–60 minutes |
| `over_60` | Over 60 minutes |

### Comprehension / usefulness (1–5)

| Score | Anchor |
|-------|--------|
| 1 | Could not explain the concept even with facilitator help |
| 2 | Needed repeated explanation; still uncertain |
| 3 | Understood with moderate facilitator support |
| 4 | Understood with light facilitation |
| 5 | Explained the concept back clearly without help |

Apply this scale to:

- Intake comprehension
- College-fit comprehension
- Recruiting Board usefulness
- Portfolio Preview usefulness
- Missing-proof understanding

### Confidence before / after (1–5)

Ask once before the journey and once after the three-action plan. Score athlete and parent/guardian separately when both are present.

| Score | Anchor |
|-------|--------|
| 1 | No clear sense of recruiting organization or next steps |
| 2 | Vague direction; cannot name concrete next actions |
| 3 | Some direction; next actions still fuzzy |
| 4 | Clear direction; can name plausible next actions |
| 5 | Clear direction and can prioritize next actions with rationale |

Do **not** treat a confidence increase as proof of recruiting outcomes.

### Next three actions (`next_actions_understood`)

| Value | Anchor |
|-------|--------|
| `yes` | Participant named three concrete next actions without facilitator prompting |
| `partial` | Named one or two, or needed heavy prompting |
| `no` | Could not name actionable next steps |

### Willingness / continuation (1–5)

| Score | Anchor |
|-------|--------|
| 1 | Explicitly not interested |
| 2 | Polite but no continuation signal |
| 3 | Open to another conversation; no commitment language |
| 4 | Requests continued support or follow-up |
| 5 | Requests continued support **and** asks how a paid guided service would work |

Do **not** ask “Would you pay $X?” until an approved pricing experiment exists.  
Do **not** treat willingness as validated revenue.

### Privacy concern category

| Value | Anchor |
|-------|--------|
| `none` | No material privacy concern raised |
| `session_retention` | Concern about what happens to typed session data |
| `sharing_third_parties` | Concern Athlete Houze will share with coaches/schools/sponsors |
| `minor_safety` | Concern about minor data, guardian control, or under-13 exposure |
| `external_email` | Concern about leaving the site for email/scheduling |
| `other_non_pii` | Other concern logged as category only |

### Technical issue category

| Value | Anchor |
|-------|--------|
| `none` | No material technical failure |
| `navigation` | Lost in routes / unclear next click |
| `session_reset` | Unexpected wipe or confusion about reset |
| `device_browser` | Device/browser limitation |
| `link_cta` | Mailto/CTA failure |
| `other` | Other non-PII technical category |

### Facilitator intervention required

| Value | Anchor |
|-------|--------|
| `none` | Family progressed with scripted guidance only |
| `light` | Occasional clarification |
| `heavy` | Facilitator had to drive most interpretation |
| `stop` | Session stopped for safety, privacy, or misunderstanding risk |

---

## Scorecard fields (complete every session)

Copy into private operator notes if needed, then transfer **codes only** to the CSV.

| Metric | Score / value | Notes (categories only) |
|--------|---------------|-------------------------|
| Journey completed | yes / partial / no | |
| Duration band | under_30 / 30_45 / 45_60 / over_60 | |
| Intake comprehension (1–5) | | |
| College-fit comprehension (1–5) | | |
| Recruiting Board usefulness (1–5) | | |
| Portfolio Preview usefulness (1–5) | | |
| Missing-proof understanding (1–5) | | |
| Parent confidence before (1–5 or n/a) | | |
| Parent confidence after (1–5 or n/a) | | |
| Athlete confidence before (1–5 or n/a) | | |
| Athlete confidence after (1–5 or n/a) | | |
| Next three actions understood | yes / partial / no | |
| Points of confusion (primary category) | intake / college_fit / board / portfolio / privacy / next_actions / none / other | |
| Highest-value capability | intake / college_fit / board / portfolio / missing_proof / next_actions / connected_journey / none | |
| Least-useful capability | intake / college_fit / board / portfolio / missing_proof / next_actions / none | |
| Requested missing capability | saved_profile / uploads / publishing / outreach / scheduling / pricing_clarity / human_guidance / other / none | |
| Willingness to continue (1–5) | | |
| Willingness to consider paid service (1–5) | | |
| Privacy concern category | | |
| Technical issue category | | |
| Facilitator intervention required | | |

### Clarity improvement (derived)

Mark `clarity_improved = yes` when **either**:

- parent after > parent before, or
- athlete after > athlete before, or
- next_actions_understood = `yes` after starting below “clear”

Otherwise `no` / `unclear`.

---

## Transfer rule

Only the CSV columns listed in the pack README / CSV header may enter the repository log. Free-form notes with identifying detail stay in the operator inbox or private notes outside the repo.

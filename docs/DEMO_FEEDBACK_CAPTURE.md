# Demo Feedback Capture

How to record learnings after founder-led demos **without** storing sensitive data in the repo or inventing traction.

**Live reference:** `/demo/walkthrough` — feedback questions section (read-only; nothing submits).

**DB-backed capture (optional):** `/dashboard/demo` feedback panel when mutations are enabled — notes are redacted via `sanitizeDemoFeedbackNote`.

---

## Post-demo questions

Ask these aloud or capture in your **external** CRM / notes tool:

1. What problem resonated most — and what felt unnecessary?
2. Would you trust this with your athlete / program / brand? Why or why not?
3. What proof would you need before a pilot or paid founding package?
4. On a 1–10 scale, how painful is this problem for you today?
5. Would you intro a pilot athlete, school, sponsor, or investor? Under what conditions?
6. What would make you say no — price, trust, timing, or something else?
7. What feature did they ask for that we should log as out-of-scope vs. roadmap?
8. Did they confuse demo walkthrough data with real traction? (If yes, clarify and note.)

---

## Feedback fields

Record these fields per demo session in your external system:

| Field | Type | Notes |
| --- | --- | --- |
| **Demo date** | ISO date | When the call happened |
| **Stakeholder type** | enum | See below |
| **Audience track used** | enum | parent, coach, school, sponsor, investor, general |
| **Flow used** | enum | 8min, 15min, custom |
| **Pain score** | 1–10 | How acute is the problem for them today |
| **Trust barrier** | short text | What blocks trust — paraphrase only |
| **Willingness-to-pay signal** | enum | none, curious, would_pay_pilot, would_pay_founding, unclear |
| **Objections heard** | short text | Paraphrase — no verbatim quotes with PII |
| **Proof gaps** | tags | e.g. "needs LOI", "needs parent reference", "needs assessment event" |
| **Intro offered** | boolean | Did they offer a warm intro |
| **Follow-up status** | enum | scheduled, pending, declined, no_response |
| **Follow-up date** | ISO date | Agreed next touchpoint |
| **Operator notes** | short text | Your synthesis — redact contact details |

### Stakeholder type values

- `parent`
- `coach`
- `school_club_facility`
- `sponsor`
- `investor`
- `operator`
- `athlete`
- `other`

---

## Pain score (1–10)

| Score | Meaning |
| --- | --- |
| 1–3 | Mild annoyance — nice to have |
| 4–6 | Real friction — actively looking for solutions |
| 7–8 | High pain — budget or time allocated to solve |
| 9–10 | Urgent — will pay or pilot quickly if trust is established |

**Do not** inflate scores to look good in investor updates. Record what they said.

---

## Willingness-to-pay signal

| Signal | Definition |
| --- | --- |
| **none** | No interest in paying or piloting |
| **curious** | Wants more info; no commitment language |
| **would_pay_pilot** | Expressed interest in pilot / assessment at a stated price range |
| **would_pay_founding** | Expressed interest in founding athlete package |
| **unclear** | Mixed signals — note why |

Record **only what they explicitly said**. Do not infer from enthusiasm alone.

---

## Trust barrier

Common categories (tag or paraphrase):

- Minor safety / guardian consent concerns
- NCAA or compliance uncertainty
- Skepticism about AI or automation
- Existing tools "good enough"
- Price without proven ROI
- Data privacy / share-safe concerns
- Timing — off-season, budget cycle
- Needs reference customer or LOI

---

## Follow-up status

| Status | When to use |
| --- | --- |
| `scheduled` | Next call or event on calendar |
| `pending` | They asked for materials; you owe a follow-up |
| `declined` | Clear no — record reason |
| `no_response` | Ghosted after agreed follow-up window |

---

## What not to store

| Data | Reason |
| --- | --- |
| Raw minor PII (full name + school + grade + contact) | Minor safety — use role labels only in repo |
| Parent phone numbers (especially scraped) | Privacy / consent |
| Minor social media handles (scraped) | Privacy |
| Full email addresses in repo notes | Use external CRM with access controls |
| Medical or injury details | Not a health record system |
| Financial account numbers | Not a payment system |
| Passwords, API keys, `DATABASE_URL` | Security |
| Verbatim transcripts with unredacted PII | Demo safety |
| Invented LOIs, pilot counts, or revenue | Traction integrity |

### No raw minor PII guidance

When logging demo feedback:

- Use **role labels**: "HS football parent, SoCal" not "Jay Smith, 16, Lincoln HS, parent@..."
- Use **organization type**: "D1 AD office" not named staff with direct contact in repo
- Store **opt-in contact details** only in your external CRM with documented consent
- If a parent shares a minor's name on a live call, **do not** paste that into git, Slack, or repo docs
- Demo athlete **Jaylen Carter** is fictional walkthrough data — do not map real minors to demo fixtures

Redaction helper: `src/lib/demo/sanitize-demo-feedback.ts` — used before DB writes on `/dashboard/demo`.

---

## Repo vs. external storage

| Store in repo | Store externally only |
| --- | --- |
| Product feedback themes (aggregated) | Individual contact records |
| Safety rule updates | Email / phone with opt-in |
| Demo script improvements | Signed LOIs |
| Known objections (anonymized) | Calendar invites with PII |

---

## After each demo

1. Complete feedback fields within 24 hours while memory is fresh
2. Update Demand Validation CRM — see [NEXT_10_DEMOS_PLAN.md](./NEXT_10_DEMOS_PLAN.md)
3. If they confused demo data with traction, add a clarifier to your next deck talking point
4. Do **not** commit `.env`, CRM exports, or raw interview transcripts

---

## Related docs

- [DEMAND_VALIDATION_CRM_PRD.md](./DEMAND_VALIDATION_CRM_PRD.md) — contact model and opt-in rules
- [SAFETY_AND_TRUST_RULES.md](./SAFETY_AND_TRUST_RULES.md) — banned claims
- [FOUNDER_DEMO_SCRIPT.md](./FOUNDER_DEMO_SCRIPT.md) — what to say on the call

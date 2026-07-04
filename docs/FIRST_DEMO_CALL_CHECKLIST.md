# First Demo Call Checklist

> Founder/investor external demo — momentum, not magic. No outcome guarantees.

## Pre-call checks (15 minutes before)

- [ ] Run `npm run launch:check` (or confirm CI passed on deploy commit)
- [ ] Confirm `SITE_URL` matches the live URL guests will use
- [ ] Confirm `APP_ENV=demo_readonly` and mutations/reset disabled
- [ ] Open `/demo` — verify thesis headline and trust line render
- [ ] Open `/investor-package` — verify demo data labeled "Not Real Traction"
- [ ] Open `/dashboard/deployment` — no blockers
- [ ] Hit `/api/healthz` — `ok: true`, no secrets in JSON
- [ ] Close unrelated tabs; disable notifications

## Route order (recommended)

1. `/demo` — public-safe narrative (2 min)
2. `/dashboard` — command center overview (2 min)
3. `/dashboard/passport` — Athlete Passport / proof cards (2 min)
4. `/dashboard/pilot-proof` — founding athlete wedge (2 min)
5. `/dashboard/gtm-proof` — discovery + pipeline (draft-only) (2 min)
6. `/investor-package` — deck-aligned proof package (3 min)
7. `/dashboard/deployment` — readiness (optional, 1 min)

## 8-minute flow (investor teaser)

| Minute | Route | Focus |
| --- | --- | --- |
| 0–1 | `/demo` | Thesis: AI Growth Staff, athlete trains / Houze runs growth engine |
| 1–3 | `/dashboard` | One athlete, one system — momentum command center |
| 3–5 | `/dashboard/passport` | Effort → proof → share-safe passport |
| 5–7 | `/investor-package` | What is built vs demo walkthrough vs not yet proven |
| 7–8 | Q&A | Capture objections and next proof asks |

## 15-minute flow (full walkthrough)

| Segment | Routes | Focus |
| --- | --- | --- |
| Hook (2 min) | `/demo` | Momentum, not magic. Athlete Graph moat. |
| Product (4 min) | `/dashboard`, `/dashboard/passport` | Growth engine + proof layer |
| Wedge (4 min) | `/dashboard/pilot-proof` | Founding athlete Growth Sprint |
| GTM (3 min) | `/dashboard/gtm-proof` | Discovery interviews, pipeline — draft-only outreach |
| Proof package (2 min) | `/investor-package` | Built vs stubbed vs next milestones |

## What to say

- "The athlete trains. Athlete Houze runs the growth engine."
- "Effort becomes proof. Proof becomes trust. Trust becomes opportunity."
- "We guarantee momentum, not magic — no scholarship or NIL outcome promises."
- "Demo-seeded data is labeled walkthrough-only — not real traction."
- "The moat is the Athlete Graph — connected proof that compounds."

## What not to say

- Do not promise scholarships, NIL deals, followers, or revenue outcomes.
- Do not claim NCAA approval or compliance guarantees.
- Do not present demo-seeded metrics as live customer traction.
- Do not share DATABASE_URL, API keys, or internal review notes.
- Do not quote raw contact emails or phone numbers from the dashboard.

## Capture feedback

- Objections heard (paraphrase — no PII)
- Features requested
- Proof gaps they care about
- Willingness to intro a pilot athlete / school / sponsor
- Follow-up date agreed

## Post-call follow-up

- [ ] Send `/investor-package` link (public URL only)
- [ ] Log discovery notes in internal CRM (not in repo)
- [ ] Update `docs/EXTERNAL_DEMO_LAUNCH_REPORT.md` known issues if needed
- [ ] Schedule next proof milestone review

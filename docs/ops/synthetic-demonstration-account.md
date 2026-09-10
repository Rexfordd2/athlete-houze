# Synthetic demonstration account

**Label:** Synthetic demonstration account — not a real athlete  
**Production origin:** https://athletehouze.com  
**Do not** record emails, Clerk subjects, passwords, or session tokens here.

This is the owner-facing demonstration identity for staff walkthroughs and the September 12 event fallback. It is **not** a consenting athlete in the owner-led pilot. Do not mix demonstration observations into athlete-validation scores.

---

## What already exists

Prompt 1 unblocked three **synthetic** Clerk testing identities on the production Clerk development instance. Display names already stored on those users:

| Code | Intended synthetic identity | Role |
| --- | --- | --- |
| A | Preview Athlete Reed | Athlete |
| B | Preview Parent Cole | Parent |
| C | Preview Coach Hayes | Coach |

Sign-in method: Clerk testing **ticket** path (`clerk.signIn({ emailAddress })`). Passwords are not the supported path (User C has password sign-in disabled).

Prompt 6 rechecked User A on live production `20ccc52`:

- `/api/auth/check` → 200, `authenticated: true`
- `/api/athlete-context` → **401**
- `/dashboard` stayed signed in (Sign in link not shown) but **`[data-active-athlete]` count = 0** and **`[data-next-step-id]` count = 0**

So the synthetic account can prove **ticket sign-in**, not the athlete journey. Do not demo Home / Studio / Graph / Passport from this account until that 401 is cleared.

---

## Public session demonstration (no Clerk)

When the dashboard badge is missing, demonstrate with the already-live public session surfaces and say the label out loud:

> This is a synthetic demonstration. It is not a real athlete, not GameSpeed, and not Ledger.

| Route | What to show |
| --- | --- |
| `/opportunity-scan` | Opportunity Scan. No Stripe. |
| `/experience` | Session Command Center. Demonstration fixtures labeled Demo. |
| `/portfolio-preview` | Demo / Not connected / Information needed labels. |
| `/football` | Public game plan. |

Session evidence type `synthetic_demo` in `src/lib/session-athlete/evidence.ts` is the in-product fixture. It must stay labeled **Demo**.

---

## Rules

- Always say **synthetic** / **demonstration** before showing data
- Never present Reed / Cole / Hayes as a founding athlete or customer
- Never attach a real minor or a real school’s private film to these accounts
- Never mark GameSpeed or Ledger Connected from a demonstration
- Do not commit new Clerk users, emails, or passwords
- Owner may mint additional synthetic users in the Clerk dashboard; keep them labeled Preview / Canary / Synthetic and out of this repo

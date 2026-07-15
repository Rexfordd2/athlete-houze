# Production Authorization Model

**Status:** Foundation only — Clerk AuthN exists on football-beta preview; resource authorization and athlete ownership are **not** implemented.

---

## Layers

| Layer | Today | Target |
|-------|--------|--------|
| Authentication (who is signed in) | Clerk session on preview (`auth()` / canary routes) | Same provider, production Clerk environment when counsel + readiness allow |
| Soft / demo gates | `mvp-guards`, operator token, allowlisted athlete IDs | Retained only for non-production demos |
| Resource authorization | Mostly absent — demo athlete store | Explicit user→athlete ownership + permission filters |
| Public surfaces | Marketing, `/football` lead magnet, investors | Remain public; no private athlete data |

---

## Temporary preview boundary

Until ownership ships:

1. Only `/dashboard/auth-check` and `/api/auth/check` require a Clerk session.
2. Existing athlete dashboards continue to use `DEMO_ATHLETE_ID` / capability identity.
3. Signing in must not imply ownership of the demo athlete graph.
4. Operator UI remains gated by existing soft operator checks (not Clerk roles yet).

---

## Non-negotiables

- Never trust identity from request bodies, query parameters, or localStorage.
- Never expose `CLERK_SECRET_KEY` to clients or commit it.
- Never present fictional ownership or live production athlete data as authenticated personal data.
- Youth privacy and legal gates remain mandatory before production private-save expansion.

---

## Next implementation phase

Authenticated user-to-athlete ownership:

1. Additive ownership tables / bindings (explicit migration approval)
2. Map Clerk subject → owned athlete record(s)
3. Protect athlete APIs and dashboards with ownership checks
4. Keep public football lead magnet anonymous-capable

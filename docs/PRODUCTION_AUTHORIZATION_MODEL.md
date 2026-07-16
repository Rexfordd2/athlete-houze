# Production Authorization Model

**Status:** Authenticated athlete ownership implemented on football-beta preview (`b61d9e6`). Clerk middleware runs on `/football` without requiring sign-in (`69b4fa5`). Save Board claim completes on Workers Neon HTTP via sequential fallback (`797b410`). Interactive Clerk User A browser E2E pending operator synthetic account. Not a legal compliance claim.

---

## Layers

| Layer | Today (preview) | Production target |
|-------|-----------------|-------------------|
| Authentication | Clerk session (`auth()` / middleware on private surfaces) | Same provider, production Clerk when counsel + readiness allow |
| Soft / demo gates | `mvp-guards`, operator token | Retained only for labeled demos / operator UI |
| Resource authorization | Explicit `athlete_user_relationships` + claim flow | Same model; production migration via approved chain |
| Public surfaces | Marketing, `/football`, investors, sign-in/up | Remain public; `/football` runs Clerk middleware without `auth.protect()`; game-plan polls stay on CPU bypass |

---

## Identity mapping

| Concept | Implementation |
|---------|----------------|
| Internal user PK | `users.id` (UUID) |
| Clerk subject | `users.clerk_subject` (unique, server-only — never returned to clients) |
| Account status | `users.account_status` (`active` \| `disabled`) |
| Helper | `getOrCreateAuthenticatedUser()` — idempotent; rejects disabled |
| Tokens stored | **None** — no Clerk tokens, no passwords |

Presence of an internal user does **not** grant athlete access.

---

## Athlete relationship model

Table: `athlete_user_relationships` (migration `0018_authenticated_athlete_ownership`)

| Field | Role |
|-------|------|
| `relationship_type` | `athlete_self` \| `guardian` \| `coach` \| `trainer` \| `authorized_operator` |
| `permission_scope` | JSON read/write allowlists (intersected with role ceilings) |
| `status` | `pending` \| `active` \| `revoked` — only `active` grants access |
| Unique | One active row per `(athlete_id, user_id, relationship_type)` |

Guardians cannot author outreach. Coaches/trainers cannot read family/private recovery scopes by default. Operators require Clerk **plus** existing operator soft gate.

Unauthorized responses use existence-hiding **404** (or **401** when unauthenticated on APIs).

---

## Anonymous claim lifecycle

Table: `anonymous_athlete_claims`

1. Public `/football` intake creates a recruiting session (anonymous).
2. Build issues a single-use claim token (raw token client-only; **hash** stored).
3. Save Board requires Clerk sign-in + valid claim token + legal/consent gates.
4. Server creates athlete + `athlete_self` relationship, links session `athlete_id`, invalidates claim.
5. Replay / second-user / expired / session mismatch / demo-id claims fail closed.

---

## Protected surfaces (preview)

Private pages and APIs under Recruiting Board, Journey, profile/progress, support-team management, passport generate/proof-cards, orchestration/agents require Clerk + ownership. Explicit `/dashboard/demo` and operator soft-gates remain separate. Public: `/`, `/football`, `/investors`, sign-in/up, health, anonymous game-plan GET, anonymous build POST.

---

## Non-negotiables

- Never trust identity from request bodies, query parameters, or localStorage.
- Never use `DEMO_ATHLETE_ID` as authenticated ownership.
- Never expose `CLERK_SECRET_KEY`, Clerk subjects, claim tokens, or internal user IDs to public HTML.
- Youth privacy and legal gates remain mandatory before production private-save expansion.

---

## Migration

| Item | Value |
|------|--------|
| Migration | `0018_authenticated_athlete_ownership` |
| Additive | Yes |
| Historical `0001`–`0017` | Unmodified |
| Production DB | Untouched |
| Historical empty-DB `0003` blocker | Remains for production migrate path |

---

## Preview verification note (`b61d9e6`)

| Check | Result |
|-------|--------|
| Preview Worker deploy | PASS |
| `dbReachable` on Worker | PASS (Neon HTTP) |
| Anonymous build → claim token | PASS (engine soft-fail expected with placeholder URL) |
| Automated ownership/claim/cross-user tests | PASS |
| Interactive User A / User B Clerk smoke | **PARTIAL** — preview DB claim verified at `797b410`; interactive Clerk browser E2E pending operator User A |
| Production Worker / DNS / DB | Untouched |

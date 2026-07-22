# Auth Provider Setup Status — Clerk + Athlete Ownership

**Phase:** Authentication foundation + authenticated athlete ownership (preview)  
**Provider:** Clerk (`@clerk/nextjs`)  
**Scope:** Isolated football-beta preview Worker only  
**This document never contains credentials.**

---

## Package

| Item | Value |
|------|--------|
| Package | `@clerk/nextjs` |
| Version | `7.5.18` |
| Interception file | `src/middleware.ts` (Edge; OpenNext Cloudflare) |
| ClerkProvider | `src/components/auth/AppClerkProvider.tsx` → root layout |
| Sign-in / sign-up | `/sign-in`, `/sign-up` |
| After sign-in | `/dashboard/setup` (participant onboarding) or validated return URL |
| After sign-up | `/dashboard/setup` (participant onboarding) or validated return URL |
| Auth canary | `/dashboard/auth-check` (diagnostics only — not the default post-auth destination) |
| After sign-out | `/football` |

---

## Route policy (preview)

| Route | Policy |
|------|--------|
| `/`, `/football`, `/investors` | Public |
| `/sign-in`, `/sign-up` | Public |
| Private athlete dashboards + recruiting-board session APIs | Clerk middleware + server ownership |
| `/api/auth/check` | Protected (401) |
| Anonymous build + football game-plan GET | Public (scrubbed) |
| Explicit `/dashboard/demo` | Soft operator gate (not owned athlete data) |

---

## Auth helpers

| Module | Role |
|--------|------|
| `src/lib/auth/identity.ts` | Clerk session identity only |
| `src/lib/auth/internal-user.ts` | `getOrCreateAuthenticatedUser()` |
| `src/lib/auth/athlete-authorization.ts` | Relationship-scoped read/write |
| `src/lib/auth/anonymous-claims.ts` | Single-use claim create/consume |
| `src/lib/auth/ownership-store.ts` | Drizzle + test memory stores |
| `src/lib/auth/page-guards.ts` / `api-guards.ts` | Page/API enforcement |

Identity is read only from Clerk `auth()`. Body/query/localStorage identity is never trusted. Subject is never returned to public clients.

---

## Ownership (this phase)

- Clerk subject → `users.clerk_subject`
- Explicit `athlete_user_relationships` (not email inference)
- Anonymous claim → `athlete_self` after Save Board
- `DEMO_ATHLETE_ID` blocked from private ownership paths
- Migration `0018_authenticated_athlete_ownership`

See `docs/PRODUCTION_AUTHORIZATION_MODEL.md`.

---

## Explicit non-goals remaining

- Production Worker / DNS / production database
- Production Clerk environment cutover
- Automated email/SMS recruiting outreach
- Legal compliance certification

---

## Preview verification notes

Interactive dual-user ownership smoke requires synthetic Clerk preview users (operator). Automated unit coverage lives in `src/lib/auth/ownership.test.ts`.

# Auth Provider Setup Status — Clerk Foundation

**Phase:** Authentication foundation (no athlete ownership)  
**Provider:** Clerk (`@clerk/nextjs`)  
**Scope:** Isolated football-beta preview Worker only  
**This document never contains credentials.**

---

## Package

| Item | Value |
|------|--------|
| Package | `@clerk/nextjs` |
| Version | `7.5.18` |
| Interception file | `src/middleware.ts` (Edge; OpenNext Cloudflare — Node `proxy.ts` unsupported) |
| ClerkProvider | `src/components/auth/AppClerkProvider.tsx` → root `src/app/layout.tsx` |
| Sign-in UI | `src/components/auth/SignInPanel.tsx` (client) → `/sign-in/[[...sign-in]]` |
| Sign-up UI | `src/components/auth/SignUpPanel.tsx` (client) → `/sign-up/[[...sign-up]]` |
| After sign-in / sign-up | `/dashboard/auth-check` (fallback redirect env + component props) |
| After sign-out | `/football` (`SignOutButton` `redirectUrl`) |

---

## Preview environment loader

| Concern | Behavior |
|---------|----------|
| File | `.env.preview.local` (gitignored via `.env*`) |
| Loader | `src/lib/deployment/load-preview-env.ts` + `scripts/run-with-preview-env.ts` |
| Commands | `build:sites:preview`, `predeploy:preview`, `deploy:sites:preview`, `smoke:preview`, `preview:env:verify` |
| Ordinary `npm run build` | Does **not** load `.env.preview.local` |
| Production `deploy:sites` | Does **not** load `.env.preview.local` |
| Required public vars (presence-only) | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CLERK_SIGN_IN_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL`, `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` |
| Deprecated names | Do **not** use `NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL` / `AFTER_SIGN_UP_URL` |
| `CLERK_SECRET_KEY` | Runtime-only on preview Worker `athlete-houze-football-beta-preview` — not required at build/preflight |

---

## Route policy (temporary)

| Route | Policy |
|------|--------|
| `/`, `/football`, `/investors` | Public |
| `/sign-in`, `/sign-up` | Public |
| `/dashboard/auth-check` | Protected (Edge middleware + page redirect) |
| `/api/auth/check` | Protected (route handler 401; not middleware) |
| Existing `/dashboard/*` athlete routes | **Unchanged** — still demo/capability identity until ownership ships |

Protecting all dashboards before ownership would falsely present shared demo athlete data as belonging to the signed-in user.

---

## Auth helpers

Server-only module: `src/lib/auth/identity.ts`

- `getOptionalAuthenticatedIdentity()`
- `getAuthenticatedIdentity()`
- `requireAuthenticatedIdentity()`
- Generic `unauthorizedJsonResponse()` (401)

Identity is read only from Clerk `auth()`. Request body, query string, and localStorage are never trusted. Subject is never returned to public clients.

---

## Explicit non-goals (this phase)

- No athlete ownership / user↔athlete binding
- No ownership migrations
- No connecting Clerk users to `DEMO_ATHLETE_ID`
- No production deploy
- No automated email/SMS recruiting outreach

**Next phase:** authenticated user-to-athlete ownership and resource authorization.

---

## Preview verification (2026-07-15)

| Check | Result |
|-------|--------|
| `npm run preview:env:verify` | Pass — five Clerk public vars present |
| Preview deploy SHA | `929d7da` |
| Preview Worker version | `355e3473-807c-4ce0-9398-c544d24ec3e6` |
| `/football`, `/investors` anonymous | 200 |
| `/api/auth/check` anonymous | **401** `{"error":"Unauthorized"}` |
| `/sign-in`, `/sign-up` | **500** — Clerk runtime on workers.dev (dashboard origin allowlist likely required) |
| `/dashboard/auth-check` anonymous | **404** until sign-in route is healthy (middleware protect cascade) |
| Interactive Clerk login | **Not completed** — blocked by sign-in 500 |
| Production Worker | Not deployed |

**Operator action:** In Clerk dashboard for the Football Beta Preview instance, allow origin  
`https://athlete-houze-football-beta-preview.athlete-houze.workers.dev` and confirm `CLERK_SECRET_KEY` matches the publishable key instance. Add `SITE_URL` to `.env.preview.local` for `smoke:preview`.

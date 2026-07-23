/**
 * Edge request interception for OpenNext Cloudflare.
 *
 * Next.js 16 renamed middleware → proxy (Node), but @opennextjs/cloudflare
 * currently supports Edge `middleware.ts` only — not Node `proxy.ts`.
 * Keep this file as `middleware.ts` until OpenNext supports proxy.
 *
 * Auth boundary: private football-beta athlete surfaces require Clerk session.
 * Resource ownership is enforced in route handlers / server components.
 * Public marketing, `/football`, investors, sign-in/up, and health stay public.
 * Explicit `/dashboard/demo` remains soft-gated (operator), not Clerk-owned athlete data.
 *
 * CPU note: high-frequency anonymous polls (`/api/football/*`, public recruiting
 * build) skip Clerk middleware entirely. The `/football` page still runs through
 * `clerkMiddleware()` for anonymous intake. Authenticated Save Board claim posts
 * to `/api/ownership/claim-save` (Clerk context, ownership-only) to avoid
 * the heavy football Server Action module graph that previously caused Worker 503s.
 */
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import type { NextFetchEvent, NextRequest } from "next/server";

const APEX_HOST = "athletehouze.com";
const WWW_HOST = `www.${APEX_HOST}`;

const isPrivateAthleteSurface = createRouteMatcher([
  "/dashboard/auth-check(.*)",
  "/dashboard",
  "/dashboard/setup(.*)",
  "/dashboard/recruiting-board(.*)",
  "/dashboard/journey(.*)",
  "/dashboard/profile(.*)",
  "/dashboard/progress(.*)",
  "/dashboard/support-team(.*)",
  "/dashboard/passport(.*)",
  // Session-scoped board APIs only — do not match static siblings like
  // /claim-save, /build, /resume (those use UUID session segments).
  "/api/recruiting-board/:sessionId/build-status(.*)",
  "/api/recruiting-board/:sessionId/coach-review(.*)",
  "/api/recruiting-board/:sessionId/messages(.*)",
  "/api/recruiting-board/:sessionId/retry(.*)",
  "/api/recruiting-board/:sessionId/target-status(.*)",
  "/api/recruiting-board/:sessionId/tracker(.*)",
  "/api/recruiting-board/:sessionId/verify(.*)",
  "/api/recruiting-board/:sessionId",
  "/api/recruiting-board/resume(.*)",
  "/api/passport/generate(.*)",
  "/api/passport/proof-cards(.*)",
  "/api/passport/publish(.*)",
  "/api/passport/share-link(.*)",
  "/api/orchestration/run(.*)",
  "/api/agents/(.*)",
  "/api/autopilot-actions/(.*)",
  "/api/ai/(.*)",
]);

/**
 * Authenticated Save Board claim — needs Clerk session context without
 * auth.protect() (handler returns JSON 401). Must not match the sessionId
 * private matcher above.
 */
const isRecruitingBoardClaimSave = createRouteMatcher([
  "/api/ownership/claim-save",
]);

/** Public create remains anonymous; claim token issued for later authenticated save. */
const isPublicRecruitingBuild = createRouteMatcher([
  "/api/recruiting-board/build",
  "/api/recruiting-board/dev-seed",
  "/api/recruiting-board/parse-existing",
]);

/**
 * Public football page + server actions — Clerk runs; authentication not required
 * until Save Board.
 */
const isPublicFootballPage = createRouteMatcher([
  "/football",
  "/football/(.*)",
]);

/** High-frequency anonymous game-plan polls — stay off Clerk middleware CPU path. */
const isPublicFootballApi = createRouteMatcher(["/api/football/(.*)"]);

function wwwApexRedirect(request: NextRequest): NextResponse | null {
  const host = request.headers.get("host")?.split(":")[0]?.toLowerCase();
  if (host !== WWW_HOST) return null;
  const url = request.nextUrl.clone();
  url.protocol = "https:";
  url.host = APEX_HOST;
  return NextResponse.redirect(url, 301);
}

function isClerkConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim());
}

/** Surfaces that bypass Clerk entirely to preserve Worker CPU on anonymous polls. */
function isClerkCpuBypassSurface(request: NextRequest): boolean {
  return isPublicRecruitingBuild(request) || isPublicFootballApi(request);
}

const clerkEdgeMiddleware = clerkMiddleware(async (auth, request) => {
  const redirect = wwwApexRedirect(request);
  if (redirect) return redirect;

  // Public football page: establish Clerk context for server actions; no protect().
  if (isPublicFootballPage(request)) {
    return;
  }

  // Save Board claim API: Clerk context without protect(); handler enforces auth.
  if (isRecruitingBoardClaimSave(request)) {
    return;
  }

  // Defense in depth — CPU bypass surfaces should not reach here.
  if (isClerkCpuBypassSurface(request)) {
    return;
  }

  if (isPrivateAthleteSurface(request)) {
    await auth.protect();
  }
});

function legacyMiddleware(request: NextRequest): NextResponse {
  return wwwApexRedirect(request) ?? NextResponse.next();
}

/**
 * When Clerk public config is absent (ordinary production builds without
 * preview env), keep www→apex behavior only. Preview builds load keys via
 * `.env.preview.local`.
 */
export default function middleware(request: NextRequest, event: NextFetchEvent) {
  const redirect = wwwApexRedirect(request);
  if (redirect) return redirect;

  if (!isClerkConfigured()) {
    return legacyMiddleware(request);
  }

  if (isClerkCpuBypassSurface(request)) {
    return NextResponse.next();
  }

  return clerkEdgeMiddleware(request, event);
}

export const config = {
  matcher: [
    /*
     * Match app routes and APIs, but skip static assets.
     * `/api/football` short-circuits before Clerk for CPU; `/football` runs Clerk.
     */
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};

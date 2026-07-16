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
 * CPU note: anonymous lead-magnet surfaces (`/football`, `/api/football/*`,
 * public recruiting build) skip Clerk middleware entirely. Clerk JWT work on
 * every public poll was exhausting Worker CPU and blocking Save Board render.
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
  "/api/recruiting-board/:sessionId(.*)",
  "/api/recruiting-board/resume(.*)",
  "/api/passport/generate(.*)",
  "/api/passport/proof-cards(.*)",
  "/api/passport/publish(.*)",
  "/api/passport/share-link(.*)",
  "/api/orchestration/run(.*)",
  "/api/agents/(.*)",
  "/api/autopilot-actions/(.*)",
]);

/** Public create remains anonymous; claim token issued for later authenticated save. */
const isPublicRecruitingBuild = createRouteMatcher([
  "/api/recruiting-board/build",
  "/api/recruiting-board/dev-seed",
  "/api/recruiting-board/parse-existing",
]);

/** Anonymous football lead magnet — must stay off Clerk middleware CPU path. */
const isPublicFootballLeadMagnet = createRouteMatcher([
  "/football",
  "/football/(.*)",
  "/api/football/(.*)",
]);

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

function isAnonymousPublicSurface(request: NextRequest): boolean {
  return isPublicRecruitingBuild(request) || isPublicFootballLeadMagnet(request);
}

const clerkEdgeMiddleware = clerkMiddleware(async (auth, request) => {
  const redirect = wwwApexRedirect(request);
  if (redirect) return redirect;

  // Defense in depth — matcher + outer wrapper also skip these.
  if (isAnonymousPublicSurface(request)) {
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
 *
 * When Clerk is configured, anonymous lead-magnet routes still bypass Clerk
 * so game-plan polls stay within Worker CPU limits.
 */
export default function middleware(request: NextRequest, event: NextFetchEvent) {
  const redirect = wwwApexRedirect(request);
  if (redirect) return redirect;

  if (!isClerkConfigured()) {
    return legacyMiddleware(request);
  }

  if (isAnonymousPublicSurface(request)) {
    return NextResponse.next();
  }

  return clerkEdgeMiddleware(request, event);
}

export const config = {
  matcher: [
    /*
     * Match app routes and APIs, but skip static assets.
     * `/api/football` and `/football` are still matched so www→apex can run;
     * the handler above short-circuits before Clerk for those paths.
     */
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};

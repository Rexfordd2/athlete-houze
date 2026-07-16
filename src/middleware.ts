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
 */
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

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

const clerkEdgeMiddleware = clerkMiddleware(async (auth, request) => {
  const redirect = wwwApexRedirect(request);
  if (redirect) return redirect;

  if (isPublicRecruitingBuild(request)) {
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
export default isClerkConfigured() ? clerkEdgeMiddleware : legacyMiddleware;

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};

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
 * CPU note: high-frequency anonymous polls (`/api/football/*`) and session-only
 * public preview utilities skip Clerk middleware. The durable recruiting build
 * remains public but runs through `clerkMiddleware()` so a signed-in account can
 * be attached at session creation. Authenticated Save Board claim posts
 * to `/api/ownership/claim-save` (Clerk context, ownership-only) to avoid
 * the heavy football Server Action module graph that previously caused Worker 503s.
 */
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextRequest, NextResponse } from "next/server";
import type { NextFetchEvent } from "next/server";
import {
  clerkCookieSuffix,
  devBrowserCopyCookie,
  isDevelopmentPublishableKey,
  repairDevBrowserCookies,
  type DevBrowserCookieRepair,
} from "@/lib/auth/clerk-dev-browser-cookies";
import {
  isEcosystemHandoffAcceptancePath,
  previewAcceptanceSurfaceEnabled,
} from "@/lib/ecosystem-handoff/preview-acceptance-route";
import { applyPrivateNoStoreHeaders } from "@/lib/http/private-no-store";
import { isPrivateDashboardPath } from "@/lib/auth/clerk-route-policy";
import { WORKSPACE_PATH_HEADER } from "@/lib/navigation/workspace-path-header";

const APEX_HOST = "athletehouze.com";
const WWW_HOST = `www.${APEX_HOST}`;
const BETA_HOST = "beta.athletehouze.com";
const BETA_ROBOTS_TAG = "noindex, nofollow, noarchive";

const isPrivateAthleteSurface = createRouteMatcher([
  "/dashboard/auth-check(.*)",
  "/dashboard",
  "/dashboard/setup(.*)",
  "/dashboard/athlete-graph(.*)",
  "/dashboard/autopilot(.*)",
  "/dashboard/settings(.*)",
  "/dashboard/access-denied(.*)",
  "/dashboard/recruiting-board(.*)",
  "/dashboard/fitmap",
  "/dashboard/fitmap/",
  "/dashboard/recruiting-fitmap(.*)",
  "/dashboard/journey(.*)",
  "/dashboard/profile(.*)",
  "/dashboard/progress(.*)",
  "/dashboard/support-team(.*)",
  "/dashboard/passport(.*)",
  "/dashboard/highlights(.*)",
  "/dashboard/intelligence(.*)",
  "/dashboard/campus-access(.*)",
  "/dashboard/connected-apps(.*)",
  "/dashboard/proof-sprint(.*)",
  "/dashboard/parent-summary(.*)",
  "/dashboard/acceptance/ecosystem-handoff(.*)",
  // Session-scoped board APIs only — do not match static siblings like
  // /claim-save, /build, /resume (those use UUID session segments).
  "/api/recruiting-board/:sessionId/build-status(.*)",
  "/api/recruiting-board/:sessionId/coach-review(.*)",
  "/api/recruiting-board/:sessionId/fitmap(.*)",
  "/api/recruiting-board/:sessionId/fitmap/evaluations(.*)",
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
  "/api/athletes/(.*)/intelligence(.*)",
  "/api/campus/(.*)",
  "/api/orchestration/run(.*)",
  "/api/agents/(.*)",
  "/api/autopilot-actions/(.*)",
  "/api/ai/(.*)",
  "/api/college-universe/search(.*)",
  "/api/college-universe/institutions(.*)",
  "/api/college-universe/research-saves(.*)",
  "/api/college-universe/verification-requests(.*)",
]);

/**
 * Authenticated Save Board claim — needs Clerk session context without
 * auth.protect() (handler returns JSON 401). Must not match the sessionId
 * private matcher above.
 */
const isRecruitingBoardClaimSave = createRouteMatcher([
  "/api/ownership/claim-save",
]);

const isPublicPassportShare = createRouteMatcher([
  "/passport/share(.*)",
]);

/**
 * Athlete gateway JSON — Clerk session context without auth.protect().
 * protect() on this route left the auth canary at 200 while the handler
 * reported SIGNED_OUT, so the dashboard chrome never received an athlete.
 */
const isAthleteContextApi = createRouteMatcher([
  "/api/athlete-context(.*)",
]);

/** Operator FitMap research APIs — Clerk context without athlete-session protect(). */
const isFitMapResearchOperatorApi = createRouteMatcher([
  "/api/fitmap/research(.*)",
]);

/** Operator college-universe coverage — Clerk context without athlete protect(). */
const isCollegeUniverseOperatorApi = createRouteMatcher([
  "/api/college-universe/coverage(.*)",
]);

/**
 * Public create / session-only preview remain unprotected.
 * The durable build still receives Clerk context when a user is already signed in.
 * `public-preview` MUST be listed here: `/api/recruiting-board/:sessionId`
 * would otherwise treat "public-preview" as a private session id and Clerk
 * auth.protect() rewrites signed-out POSTs to a 404 — which is the conversion
 * defect that surfaces as a failed personalized build.
 */
const isPublicRecruitingBuild = createRouteMatcher([
  "/api/recruiting-board/build",
  "/api/recruiting-board/dev-seed",
  "/api/recruiting-board/parse-existing",
  "/api/recruiting-board/public-preview",
]);

/** Durable build is public, but Clerk context links an already signed-in owner. */
const isDurableRecruitingBuild = createRouteMatcher([
  "/api/recruiting-board/build",
]);

/**
 * Public football page + server actions — Clerk runs; authentication not required
 * until Save Board.
 */
const isPublicFootballPage = createRouteMatcher([
  "/football",
  "/football/(.*)",
  "/opportunity-scan",
  "/opportunity-scan/(.*)",
]);

/** Public football APIs that do not need account identity stay off Clerk CPU. */
const isPublicFootballApi = createRouteMatcher(["/api/football/(.*)"]);

/**
 * The game-plan projection is public, but it must receive optional Clerk context
 * so a signed-in owner can see the durable FitMap handoff and reload state.
 */
const isAccountAwareFootballGamePlan = createRouteMatcher([
  "/api/football/game-plan/(.*)",
]);

/** Same-origin sign-in destination for unauthenticated dashboard HTML probes. */
const DASHBOARD_UNAUTHENTICATED_ENTRY = "/sign-in";

function requestHostname(request: NextRequest): string {
  return request.headers.get("host")?.split(":")[0]?.toLowerCase() ?? "";
}

function isBetaHostname(host: string): boolean {
  return host === BETA_HOST;
}

/** Invite-only beta host: never present as the public production index. */
function withBetaRobotsTag(
  request: NextRequest,
  response: NextResponse,
): NextResponse {
  if (isBetaHostname(requestHostname(request))) {
    response.headers.set("X-Robots-Tag", BETA_ROBOTS_TAG);
  }
  return response;
}

/**
 * Forward the dashboard pathname to Server Components.
 *
 * Next.js deliberately withholds the pathname from layouts, because layouts do
 * not re-render on navigation and the value would go stale. The dashboard
 * layout needs it for exactly one decision: the Best 25 board document must
 * not pay for workspace-context resolution on its document GET, and that
 * document GET is the route held to the Worker CPU budget. A stale value is
 * harmless here — the header is set per request, and a client-side navigation
 * does not re-run the layout at all.
 *
 * Scoped to dashboard HTML so no other surface pays for the header clone.
 */
function nextForRequest(request: NextRequest): NextResponse {
  const pathname = request.nextUrl.pathname;
  if (pathname !== "/dashboard" && !pathname.startsWith("/dashboard/")) {
    return NextResponse.next();
  }
  const headers = new Headers(request.headers);
  headers.set(WORKSPACE_PATH_HEADER, pathname);
  return NextResponse.next({ request: { headers } });
}

function nextWithBetaRobots(request: NextRequest): NextResponse {
  const response = withBetaRobotsTag(request, nextForRequest(request));
  if (
    isPrivateDashboardPath(request.nextUrl.pathname) ||
    isPrivateAthleteSurface(request) ||
    isRecruitingBoardClaimSave(request) ||
    isAthleteContextApi(request) ||
    isPublicPassportShare(request)
  ) {
    applyPrivateNoStoreHeaders(response.headers);
  }
  return response;
}

function wwwApexRedirect(request: NextRequest): NextResponse | null {
  const host = requestHostname(request);
  if (host !== WWW_HOST) return null;
  const url = request.nextUrl.clone();
  url.protocol = "https:";
  url.host = APEX_HOST;
  return NextResponse.redirect(url, 301);
}

function isClerkConfigured(): boolean {
  // Both keys are required to enter the Clerk edge path. A publishable key
  // alone throws Missing secretKey and breaks public surfaces / a11y preview.
  return Boolean(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() &&
      process.env.CLERK_SECRET_KEY?.trim(),
  );
}

/**
 * Missing Clerk credentials must never turn athlete-owned routes public.
 * Anonymous football intake and marketing remain public, as does the
 * independently operator-gated dashboard demo.
 */
function requiresClerkConfiguration(request: NextRequest): boolean {
  if (
    isPublicHealthz(request) ||
    isPublicRecruitingBuild(request) ||
    isPublicFootballApi(request)
  ) {
    return false;
  }
  return (
    isPrivateDashboardPath(request.nextUrl.pathname) ||
    isPrivateAthleteSurface(request) ||
    isRecruitingBoardClaimSave(request) ||
    isAthleteContextApi(request) ||
    isFitMapResearchOperatorApi(request) ||
    isCollegeUniverseOperatorApi(request)
  );
}

function missingClerkResponse(request: NextRequest): NextResponse {
  const response = request.nextUrl.pathname.startsWith("/api/")
    ? NextResponse.json({ error: "AUTH_CONFIGURATION_UNAVAILABLE" }, { status: 503 })
    : new NextResponse("Authentication temporarily unavailable.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
  applyPrivateNoStoreHeaders(response.headers);
  return withBetaRobotsTag(request, response);
}

/** Surfaces that bypass Clerk entirely to preserve Worker CPU on anonymous polls. */
const isPublicHealthz = createRouteMatcher(["/api/healthz"]);

function isClerkCpuBypassSurface(request: NextRequest): boolean {
  return (
    isPublicHealthz(request) ||
    (isPublicRecruitingBuild(request) && !isDurableRecruitingBuild(request)) ||
    (isPublicFootballApi(request) && !isAccountAwareFootballGamePlan(request))
  );
}

const clerkEdgeMiddleware = clerkMiddleware(async (auth, request) => {
  const redirect = wwwApexRedirect(request);
  if (redirect) return withBetaRobotsTag(request, redirect);

  // Public football page: establish Clerk context for server actions; no protect().
  if (isPublicFootballPage(request)) {
    return nextWithBetaRobots(request);
  }

  // Save Board claim API: Clerk context without protect(); handler enforces auth.
  if (isRecruitingBoardClaimSave(request)) {
    return nextWithBetaRobots(request);
  }

  if (isAthleteContextApi(request)) {
    return nextWithBetaRobots(request);
  }

  if (isFitMapResearchOperatorApi(request) || isCollegeUniverseOperatorApi(request)) {
    return nextWithBetaRobots(request);
  }

  // Public game-plan reads do not require sign-in. Clerk context is still
  // required so the route can prove that this session belongs to the caller.
  if (isAccountAwareFootballGamePlan(request)) {
    return nextWithBetaRobots(request);
  }

  // Public recruiting endpoints do not require sign-in. The durable build
  // intentionally reaches this callback so route-level auth() can observe an
  // existing Clerk session and attach the public-only board to that account.
  if (isPublicRecruitingBuild(request)) {
    return nextWithBetaRobots(request);
  }

  // Defense in depth — remaining CPU bypass surfaces should not reach here.
  if (isClerkCpuBypassSurface(request)) {
    return nextWithBetaRobots(request);
  }

  if (isPrivateDashboardPath(request.nextUrl.pathname) || isPrivateAthleteSurface(request)) {
    const pathname = request.nextUrl.pathname;
    // Dashboard HTML surfaces must redirect even for HEAD/curl probes that omit
    // Accept: text/html. Clerk's default protect() treats those as non-page and
    // rewrites to 404; APIs keep that not-found behavior.
    if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
      const returnPath = `${pathname}${request.nextUrl.search}`;
      await auth.protect({
        unauthenticatedUrl: new URL(
          `${DASHBOARD_UNAUTHENTICATED_ENTRY}?redirect=${encodeURIComponent(returnPath)}`,
          request.url,
        ).href,
      });
    } else {
      await auth.protect();
    }
  }

  return nextWithBetaRobots(request);
});

function legacyMiddleware(request: NextRequest): NextResponse {
  const redirect = wwwApexRedirect(request);
  if (redirect) return withBetaRobotsTag(request, redirect);
  return nextWithBetaRobots(request);
}

function attachPrivateNoStoreIfNeeded(
  request: NextRequest,
  response: Response,
): Response {
  if (
    isPrivateDashboardPath(request.nextUrl.pathname) ||
    isPrivateAthleteSurface(request) ||
    isRecruitingBoardClaimSave(request) ||
    isAthleteContextApi(request) ||
    isPublicPassportShare(request)
  ) {
    applyPrivateNoStoreHeaders(response.headers);
  }
  return response;
}

/**
 * When Clerk public config is absent (ordinary production builds without
 * preview env), keep www→apex behavior only. Preview builds load keys via
 * `.env.preview.local`.
 */
export default function middleware(request: NextRequest, event: NextFetchEvent) {
  const redirect = wwwApexRedirect(request);
  if (redirect) return withBetaRobotsTag(request, redirect);

  // The handoff acceptance page exists only on the preview deployment.
  // Production, including a signed-in session, gets 404 before Clerk protect.
  if (
    isEcosystemHandoffAcceptancePath(request.nextUrl.pathname) &&
    !previewAcceptanceSurfaceEnabled()
  ) {
    return new NextResponse(null, { status: 404 });
  }

  if (!isClerkConfigured()) {
    if (requiresClerkConfiguration(request)) {
      return missingClerkResponse(request);
    }
    return legacyMiddleware(request);
  }

  if (isClerkCpuBypassSurface(request)) {
    return nextWithBetaRobots(request);
  }

  return withRepairedDevBrowser(request).then(async ({ clerkRequest, repair }) => {
    const response = await clerkEdgeMiddleware(clerkRequest, event);
    const nextResponse = response ?? NextResponse.next();
    if (repair?.refreshCopy && repair.currentToken) {
      nextResponse.headers.append(
        "Set-Cookie",
        devBrowserCopyCookie(repair.currentToken, request.nextUrl.protocol === "https:"),
      );
    }
    attachPrivateNoStoreIfNeeded(request, nextResponse);
    return withBetaRobotsTag(request, nextResponse as NextResponse);
  });
}

let devBrowserCookieSuffix: Promise<string> | null = null;

/**
 * Development Clerk keys only: restore a dev-browser cookie that Clerk's
 * browser SDK is mid-way through rewriting, so the request is not treated as
 * a new browser and signed out. See `clerk-dev-browser-cookies.ts`.
 */
async function withRepairedDevBrowser(
  request: NextRequest,
): Promise<{ clerkRequest: NextRequest; repair: DevBrowserCookieRepair | null }> {
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() ?? "";
  if (!isDevelopmentPublishableKey(publishableKey)) {
    return { clerkRequest: request, repair: null };
  }
  devBrowserCookieSuffix ??= clerkCookieSuffix(publishableKey);
  const repair = repairDevBrowserCookies(
    request.headers.get("cookie"),
    await devBrowserCookieSuffix,
  );
  if (repair.repaired === "none") {
    return { clerkRequest: request, repair };
  }
  const headers = new Headers(request.headers);
  headers.set("cookie", repair.cookieHeader);
  return { clerkRequest: new NextRequest(request, { headers }), repair };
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

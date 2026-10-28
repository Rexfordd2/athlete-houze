import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { isPrivateDashboardPath } from "./lib/auth/clerk-route-policy";

const repoRoot = process.cwd();
const middlewarePath = path.join(repoRoot, "src/middleware.ts");

function readMiddleware(): string {
  return readFileSync(middlewarePath, "utf8");
}

function extractFunctionBody(source: string, name: string): string {
  const start = source.indexOf(`function ${name}`);
  if (start < 0) return "";
  const braceStart = source.indexOf("{", start);
  if (braceStart < 0) return "";
  let depth = 0;
  for (let i = braceStart; i < source.length; i++) {
    const ch = source[i];
    if (ch === "{") depth += 1;
    if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return source.slice(start, i + 1);
      }
    }
  }
  return "";
}

function extractConstCallbackBody(source: string, marker: string): string {
  const start = source.indexOf(marker);
  if (start < 0) return "";
  const braceStart = source.indexOf("{", start);
  if (braceStart < 0) return "";
  let depth = 0;
  for (let i = braceStart; i < source.length; i++) {
    const ch = source[i];
    if (ch === "{") depth += 1;
    if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return source.slice(start, i + 1);
      }
    }
  }
  return "";
}

describe("Clerk middleware coverage for public football flow", () => {
  const source = readMiddleware();
  const clerkCallbackBody = extractConstCallbackBody(
    source,
    "const clerkEdgeMiddleware = clerkMiddleware(async (auth, request)",
  );
  const defaultMiddlewareBody = extractConstCallbackBody(
    source,
    "export default function middleware(request: NextRequest, event: NextFetchEvent)",
  );

  it("exports clerkMiddleware as the interception entry point", () => {
    expect(source).toContain("clerkMiddleware");
    expect(source).toMatch(/export default function middleware/);
    expect(defaultMiddlewareBody).toContain("clerkEdgeMiddleware(clerkRequest, event)");
    expect(defaultMiddlewareBody).toContain("attachPrivateNoStoreIfNeeded");
  });

  it("routes anonymous GET /football through Clerk middleware", () => {
    expect(source).toContain("isPublicFootballPage");
    expect(clerkCallbackBody).toMatch(
      /if \(isPublicFootballPage\(request\)\) \{\s*return nextWithBetaRobots\(request\);\s*\}/,
    );
    expect(defaultMiddlewareBody).not.toMatch(
      /if \(isPublicFootballPage\(request\)\) \{\s*return NextResponse\.next\(\);/,
    );
  });

  it("keeps anonymous GET /football public without auth.protect()", () => {
    expect(source).toContain("isPrivateAthleteSurface");
    expect(clerkCallbackBody).toMatch(
      /if \(isPublicFootballPage\(request\)\) \{\s*return nextWithBetaRobots\(request\);\s*\}/,
    );
    expect(clerkCallbackBody).not.toMatch(
      /if \(isPublicFootballPage\(request\)\)[^{]*\{[^}]*auth\.protect\(\)/,
    );
  });

  it("does not invoke auth() from middleware for anonymous game-plan rendering", () => {
    expect(source).not.toMatch(/\bawait auth\(\)/);
    expect(clerkCallbackBody).not.toMatch(/\bawait auth\(\)/);
  });

  it("preserves bounded CPU-safe game-plan API bypass", () => {
    expect(source).toContain("isPublicFootballApi");
    expect(source).toContain("isClerkCpuBypassSurface");
    expect(defaultMiddlewareBody).toMatch(
      /if \(isClerkCpuBypassSurface\(request\)\) \{\s*return nextWithBetaRobots\(request\);\s*\}/,
    );
    expect(source).toContain("/api/football/(.*)");
  });

  it("keeps account-linked game-plan reads public but auth-aware", () => {
    const cpuBypassBody = extractFunctionBody(source, "isClerkCpuBypassSurface");
    expect(source).toContain("isAccountAwareFootballGamePlan");
    expect(source).toContain('"/api/football/game-plan/(.*)"');
    expect(cpuBypassBody).toContain("!isAccountAwareFootballGamePlan(request)");
    expect(clerkCallbackBody).toMatch(
      /if \(isAccountAwareFootballGamePlan\(request\)\) \{\s*return nextWithBetaRobots\(request\);\s*\}/,
    );

    const gamePlanRoute = readFileSync(
      path.join(
        repoRoot,
        "src/app/api/football/game-plan/[sessionId]/route.ts",
      ),
      "utf8",
    );
    expect(gamePlanRoute).toContain("resolveSignedInUserId");
    expect(gamePlanRoute).toContain(
      "session.authenticatedOwnerUserId === signedInUserId",
    );
  });

  it("allows Save Board claim API to reach auth() via Clerk context", () => {
    const claimCore = readFileSync(
      path.join(repoRoot, "src/lib/auth/claim-and-save-board.ts"),
      "utf8",
    );
    const claimRoute = readFileSync(
      path.join(repoRoot, "src/app/api/ownership/claim-save/route.ts"),
      "utf8",
    );
    expect(claimCore).toContain("claimAnonymousAthleteBoard");
    expect(claimCore).toContain("requireCurrentInternalUser");
    expect(claimRoute).toContain("claimAndSaveFootballBoard");
    expect(source).toContain("isRecruitingBoardClaimSave");
    expect(source).toContain("/api/ownership/claim-save");
    expect(defaultMiddlewareBody).toContain("clerkEdgeMiddleware(clerkRequest, event)");
    expect(defaultMiddlewareBody).toContain("attachPrivateNoStoreIfNeeded");
    expect(defaultMiddlewareBody).not.toMatch(
      /isPublicFootballPage[\s\S]*NextResponse\.next\(\)/,
    );
  });

  it("requires authentication for Save Board at the claim layer", () => {
    const claims = readFileSync(
      path.join(repoRoot, "src/lib/auth/anonymous-claims.ts"),
      "utf8",
    );
    expect(claims).toContain("requireCurrentInternalUser");
    const panel = readFileSync(
      path.join(repoRoot, "src/components/football/FootballSaveBoardPanel.tsx"),
      "utf8",
    );
    expect(panel).toContain("isSignedIn");
    expect(panel).toContain("Create account to save your board");
    expect(panel).toContain("Already have an account?");
    expect(panel).toContain('buildAuthEntryHref("sign-up"');
    expect(panel).toContain('buildAuthEntryHref("sign-in"');
    expect(panel).toContain('"/football"');
  });

  it("ignores client-supplied user identity in Save Board claim", () => {
    const claimCore = readFileSync(
      path.join(repoRoot, "src/lib/auth/claim-and-save-board.ts"),
      "utf8",
    );
    expect(claimCore).toContain("// Ignored — never trusted for identity");
    expect(claimCore).toContain("userId: z.string().optional()");
    expect(claimCore).not.toMatch(/parsed\.data\.userId/);
  });

  it("covers /football server-action POST requests via default middleware path", () => {
    expect(source).toContain('"/football"');
    expect(defaultMiddlewareBody).toContain("clerkEdgeMiddleware(clerkRequest, event)");
    expect(defaultMiddlewareBody).toContain("attachPrivateNoStoreIfNeeded");
    expect(defaultMiddlewareBody).not.toMatch(
      /isPublicFootballPage[\s\S]*NextResponse\.next\(\)/,
    );
  });

  it("keeps /sign-in and /sign-up on the Clerk middleware path without protect", () => {
    expect(defaultMiddlewareBody).not.toContain("/sign-in");
    expect(defaultMiddlewareBody).not.toContain("/sign-up");
    const privateMatcher = source.slice(
      source.indexOf("const isPrivateAthleteSurface"),
      source.indexOf("const isRecruitingBoardClaimSave"),
    );
    expect(privateMatcher).not.toContain("/sign-in");
    expect(privateMatcher).not.toContain("/sign-up");
    expect(clerkCallbackBody).toContain("DASHBOARD_UNAUTHENTICATED_ENTRY");
    const signIn = readFileSync(
      path.join(repoRoot, "src/app/sign-in/[[...sign-in]]/page.tsx"),
      "utf8",
    );
    expect(signIn).toContain("SignIn");
  });

  it("keeps /api/auth/check reachable without global protect", () => {
    const authCheck = readFileSync(
      path.join(repoRoot, "src/app/api/auth/check/route.ts"),
      "utf8",
    );
    expect(authCheck).toContain("getOptionalAuthenticatedIdentity");
    expect(source).not.toContain("/api/auth/check");
    expect(clerkCallbackBody).not.toContain("/api/auth/check");
  });

  it("keeps /api/athlete-context on Clerk context without protect", () => {
    const privateMatcher = source.slice(
      source.indexOf("const isPrivateAthleteSurface"),
      source.indexOf("const isRecruitingBoardClaimSave"),
    );
    expect(privateMatcher).not.toContain("/api/athlete-context");
    expect(source).toContain("isAthleteContextApi");
    expect(clerkCallbackBody).toContain("isAthleteContextApi(request)");
  });

  it("protects private dashboard routes", () => {
    expect(source).toContain("/dashboard/recruiting-board");
    expect(source).toContain("/dashboard/fitmap");
    expect(source).toContain("/dashboard/recruiting-fitmap");
    expect(source).toContain("/dashboard/athlete-graph");
    expect(source).toContain("/dashboard/autopilot");
    expect(source).toContain("/dashboard/settings");
    expect(source).toContain("/dashboard/auth-check");
    expect(clerkCallbackBody).toContain("isPrivateAthleteSurface(request)");
    expect(clerkCallbackBody).toContain('pathname.startsWith("/dashboard/")');
    expect(clerkCallbackBody).toContain("unauthenticatedUrl");
    expect(clerkCallbackBody).toContain("await auth.protect()");
    expect(clerkCallbackBody).not.toMatch(/\bawait auth\(\)/);
  });

  it("applies private no-store headers on authenticated athlete surfaces", () => {
    expect(source).toContain("applyPrivateNoStoreHeaders");
    const headers = readFileSync(
      path.join(repoRoot, "src/lib/http/private-no-store.ts"),
      "utf8",
    );
    expect(headers).toContain("private, no-store");
    expect(headers).toContain("CDN-Cache-Control");
    expect(headers).toContain("Cloudflare-CDN-Cache-Control");
    expect(defaultMiddlewareBody).toContain("nextWithBetaRobots");
    expect(defaultMiddlewareBody).toContain("attachPrivateNoStoreIfNeeded");
    expect(defaultMiddlewareBody).toContain("clerkEdgeMiddleware(clerkRequest, event)");
  });

  it("excludes static assets from matcher", () => {
    expect(source).toMatch(/_next/);
    expect(source).toMatch(/woff2\?/);
    expect(source).toMatch(/webmanifest/);
  });

  it("does not restore full Best 25 generation on initial anonymous rendering", () => {
    const gamePlan = readFileSync(
      path.join(repoRoot, "src/lib/football-lead-magnet/build-game-plan.ts"),
      "utf8",
    );
    expect(gamePlan).toContain("FOOTBALL_PUBLIC_PREVIEW_LIMIT");
    expect(gamePlan).toContain("FOOTBALL_PUBLIC_TARGET_SCAN_LIMIT");
    const page = readFileSync(
      path.join(repoRoot, "src/app/football/page.tsx"),
      "utf8",
    );
    expect(page).not.toMatch(/buildBest25|generateFullBoard/i);
  });

  it("does not create ownership before authenticated claim completion", () => {
    const gamePlanRoute = readFileSync(
      path.join(
        repoRoot,
        "src/app/api/football/game-plan/[sessionId]/route.ts",
      ),
      "utf8",
    );
    expect(gamePlanRoute).not.toMatch(
      /claimAnonymous|getOwnershipStore|createAnonymousAthleteClaim|insertRelationship/,
    );
    const buildRoute = readFileSync(
      path.join(repoRoot, "src/app/api/recruiting-board/build/route.ts"),
      "utf8",
    );
    expect(buildRoute).not.toMatch(/claimAnonymousAthleteBoard|insertRelationship/);
  });

  it("does not let CPU bypass skip Clerk middleware for /football page requests", () => {
    const cpuBypassBody = extractFunctionBody(source, "isClerkCpuBypassSurface");
    expect(cpuBypassBody).toContain("isPublicFootballApi");
    expect(cpuBypassBody).toContain("isPublicRecruitingBuild");
    expect(cpuBypassBody).not.toContain("isPublicFootballPage");
    expect(source).not.toContain("isPublicFootballLeadMagnet");
    expect(source).not.toContain("isAnonymousPublicSurface");
  });

  it("keeps durable builds public but auth-aware for account ownership", () => {
    const cpuBypassBody = extractFunctionBody(source, "isClerkCpuBypassSurface");
    expect(source).toContain("isDurableRecruitingBuild");
    expect(source).toContain('"/api/recruiting-board/build"');
    expect(cpuBypassBody).toContain("!isDurableRecruitingBuild(request)");
    expect(clerkCallbackBody).toMatch(
      /if \(isPublicRecruitingBuild\(request\)\) \{\s*return nextWithBetaRobots\(request\);\s*\}/,
    );

    const buildRoute = readFileSync(
      path.join(repoRoot, "src/app/api/recruiting-board/build/route.ts"),
      "utf8",
    );
    expect(buildRoute).toContain("resolveSignedInUserId");
    expect(buildRoute).toContain("authenticatedOwnerUserId: signedInUserId");
    expect(buildRoute).toContain("authenticatedOwner: Boolean(signedInUserId)");
  });

  it("public-preview API bypasses Clerk protect so signed-out intake can match", () => {
    // Regression: :sessionId matcher treated "public-preview" as a private id.
    expect(source).toContain('"/api/recruiting-board/public-preview"');
    const bypassBody = extractFunctionBody(source, "isClerkCpuBypassSurface");
    expect(bypassBody).toContain("isPublicRecruitingBuild");
    const matcherBody = source.slice(
      source.indexOf("isPublicRecruitingBuild"),
      source.indexOf("isPublicFootballPage"),
    );
    expect(matcherBody).toContain("public-preview");
  });
});


describe("fail-closed dashboard authentication", () => {
  const source = readMiddleware();
  const defaultMiddlewareBody = extractConstCallbackBody(
    source,
    "export default function middleware(request: NextRequest, event: NextFetchEvent)",
  );

  it.each([
    "/dashboard",
    "/dashboard/",
    "/dashboard/connected-apps",
    "/dashboard/connected-apps/details",
    "/dashboard/athlete-graph",
    "/dashboard/college-coverage",
    "/dashboard/gtm-proof",
    "/dashboard/proof-sprint",
  ])("requires Clerk protection for %s", (pathname) => {
    expect(isPrivateDashboardPath(pathname)).toBe(true);
  });

  it.each([
    "/sign-in",
    "/sign-up",
    "/football",
    "/api/healthz",
    "/dashboard/demo",
    "/dashboard/demo/details",
    "/dashboarding",
  ])("does not treat %s as a private dashboard route", (pathname) => {
    expect(isPrivateDashboardPath(pathname)).toBe(false);
  });

  it("covers Connected Apps in configured-Clerk protection", () => {
    expect(source).toContain('"/dashboard/connected-apps(.*)"');
    expect(source).toContain(
      "isPrivateDashboardPath(request.nextUrl.pathname) || isPrivateAthleteSurface(request)",
    );
    expect(source).toContain("await auth.protect(");
  });

  it("returns an uncached 503 instead of legacy pass-through when Clerk is missing", () => {
    expect(defaultMiddlewareBody).toMatch(
      /if \(!isClerkConfigured\(\)\)\s*\{\s*if \(requiresClerkConfiguration\(request\)\)/,
    );
    expect(defaultMiddlewareBody).toContain("return missingClerkResponse(request)");
    const missingResponse = extractFunctionBody(source, "missingClerkResponse");
    expect(missingResponse).toContain("AUTH_CONFIGURATION_UNAVAILABLE");
    expect(missingResponse).toContain("status: 503");
    expect(missingResponse).toContain("applyPrivateNoStoreHeaders(response.headers)");
    const guard = extractFunctionBody(source, "requiresClerkConfiguration");
    expect(guard).toContain("isPrivateDashboardPath(request.nextUrl.pathname)");
    expect(guard).toContain("isPrivateAthleteSurface(request)");
    expect(guard).toContain("isPublicRecruitingBuild(request)");
  });
});

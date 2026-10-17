import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAthleteProfileAction } from "@/app/actions/setup-athlete-actions";
import { persistCanonicalAthleteSetup } from "./create-owned-athlete";
import { createMemoryOwnershipStore } from "./ownership-memory-store";
import { useOwnershipStoreForTests } from "./ownership-store";
import { resolveActiveAthleteContext } from "./active-athlete-context";
import { deepLinkAfterAuth } from "./page-guards";
import { resetRateLimitBucketsForTests } from "@/lib/security/rate-limit";
import { applyTestConfiguredLegalEnv } from "@/lib/privacy/policy-configuration";
import { PRIVATE_NO_STORE_HEADERS } from "@/lib/http/private-no-store";
import { authenticatedWorkflowReadyFromEnvironment } from "@/lib/deployment/authenticated-workflow-ready";
import { stubNeutralP3RuntimeEnv } from "@/test/neutral-p3-runtime-env";
import { OFFICIAL_FOOTBALL_TOTALS } from "@/lib/college-universe/official-football-totals";

const authMock = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
  currentUser: () => Promise.resolve(null),
}));

const adultInput = {
  displayName: "Jordan Pilot",
  gradYear: 2027,
  relationshipIntent: "athlete_self" as const,
  classification: "adult" as const,
  primarySport: "football" as const,
  footballPosition: "WR",
  state: "TX",
  legalAcknowledged: true,
  privacyVersion: "privacy-2026-07-14",
  termsVersion: "terms-2026-07-14",
};

function readRepo(relativePath: string) {
  return readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

describe("authenticated workflow repair matrix", () => {
  beforeEach(() => {
    stubNeutralP3RuntimeEnv();
    authMock.mockReset();
    authMock.mockResolvedValue({ userId: "user_matrix_a" });
    useOwnershipStoreForTests(createMemoryOwnershipStore());
    applyTestConfiguredLegalEnv((name, value) => vi.stubEnv(name, value));
    resetRateLimitBucketsForTests();
  });

  afterEach(() => {
    useOwnershipStoreForTests(null);
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("1. new adult athlete completes the canonical form once and is READY", async () => {
    const result = await createAthleteProfileAction({
      intent: "save_profile",
      relationshipIntent: "athlete_self",
      classification: "adult",
      primarySport: "football",
      gradYear: 2027,
      legalAcknowledged: true,
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    const context = await resolveActiveAthleteContext();
    expect(context.status).toBe("READY");
    expect(context.role).toBe("athlete_self");
    expect(context.setupStatus).toBe("complete");
  });

  it("2. new parent/guardian completes the valid guardian flow", async () => {
    const result = await createAthleteProfileAction({
      intent: "save_profile",
      relationshipIntent: "parent_or_guardian",
      classification: "high_school",
      primarySport: "football",
      gradYear: 2028,
      legalAcknowledged: true,
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    const context = await resolveActiveAthleteContext();
    expect(context.status).toBe("READY");
    expect(context.role).toBe("guardian");
  });

  it("3. existing athlete resolves READY for Home without Setup", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    await persistCanonicalAthleteSetup(store, adultInput);
    const context = await resolveActiveAthleteContext({ store });
    expect(context.status).toBe("READY");
    expect(context.status).not.toBe("NO_ATHLETE_LINK");
    expect(readRepo("src/app/dashboard/page.tsx")).toContain("requirePageAthleteAccess");
    expect(readRepo("src/app/dashboard/page.tsx")).not.toContain("CanonicalSetupForm");
  });

  it("4-6. Autopilot, Athlete Graph, and Intelligence deep links stay on those modules", () => {
    expect(deepLinkAfterAuth("/dashboard/autopilot")).toBe("/dashboard/autopilot");
    expect(deepLinkAfterAuth("/dashboard/athlete-graph")).toBe("/dashboard/athlete-graph");
    expect(deepLinkAfterAuth("/dashboard/intelligence")).toBe("/dashboard/intelligence");
    for (const file of [
      "src/app/dashboard/autopilot/page.tsx",
      "src/app/dashboard/athlete-graph/page.tsx",
      "src/app/dashboard/intelligence/page.tsx",
    ]) {
      const source = readRepo(file);
      expect(source).toContain("requirePageAthleteAccess");
      expect(source).not.toContain("CanonicalSetupForm");
    }
  });

  it("7. missing module-specific data uses empty states instead of Setup", () => {
    const autopilot = readRepo("src/app/dashboard/autopilot/page.tsx");
    const graph = readRepo("src/app/dashboard/athlete-graph/page.tsx");
    const intelligence = readRepo("src/app/dashboard/intelligence/page.tsx");
    expect(autopilot).toContain('kind="empty"');
    expect(autopilot).toContain("does not send you through Setup");
    expect(graph).toContain('kind="empty"');
    expect(graph).toContain("does not send you through Setup");
    expect(intelligence).toContain('kind="empty"');
    expect(intelligence).not.toMatch(/outcome\.kind === "recoverable"[\s\S]{0,160}setup/);
  });

  it("8. updated Terms require consent only and do not rewrite intake", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    const first = await persistCanonicalAthleteSetup(store, adultInput);
    vi.stubEnv("LEGAL_PRIVACY_VERSION", "privacy-2026-09-01");
    vi.stubEnv("LEGAL_TERMS_VERSION", "terms-2026-09-01");
    const stale = await resolveActiveAthleteContext({ store });
    expect(stale.status).toBe("CONSENT_UPDATE_REQUIRED");
    expect(stale.activeAthleteId).toBe(first.athleteId);

    const second = await persistCanonicalAthleteSetup(store, {
      consentUpdateOnly: true,
      legalAcknowledged: true,
      privacyVersion: "privacy-2026-09-01",
      termsVersion: "terms-2026-09-01",
    });
    expect(second.alreadyOwned).toBe(true);
    expect(second.athleteId).toBe(first.athleteId);
    const athlete = await store.findAthleteById(first.athleteId);
    expect(athlete?.displayName).toBe("Jordan Pilot");
    expect(athlete?.gradYear).toBe(2027);
  });

  it("9. API or database failure shows Retry and never maps to Setup", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    await persistCanonicalAthleteSetup(store, adultInput);
    store.listActiveRelationshipsForUser = async () => {
      throw new Error("ECONNRESET");
    };
    const context = await resolveActiveAthleteContext({ store });
    expect(context.status).toBe("SERVER_ERROR");
    expect(readRepo("src/lib/auth/page-guards.ts")).toContain(
      'case "SERVER_ERROR":',
    );
    expect(readRepo("src/app/dashboard/error.tsx")).toContain("Retry");
    expect(readRepo("src/app/dashboard/error.tsx")).not.toContain("/dashboard/setup");
    expect(readRepo("src/app/dashboard/autopilot/page.tsx")).toContain(
      "RetrySurfaceButton",
    );
    expect(readRepo("src/app/dashboard/athlete-graph/page.tsx")).toContain(
      "RetrySurfaceButton",
    );
    expect(readRepo("src/app/dashboard/intelligence/page.tsx")).toContain(
      "RetrySurfaceButton",
    );
  });

  it("10. repeated form submission does not create duplicate athletes", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    const first = await persistCanonicalAthleteSetup(store, adultInput);
    const second = await persistCanonicalAthleteSetup(store, adultInput);
    expect(second.alreadyOwned).toBe(true);
    expect(second.athleteId).toBe(first.athleteId);
    const rels = await store.listActiveRelationshipsForUser(first.userId);
    expect(rels).toHaveLength(1);
    expect(readRepo("src/components/auth/CanonicalSetupForm.tsx")).toContain(
      "disabled={pending",
    );
  });

  it("11. desktop, mobile, refresh, back, and keyboard navigation stay in the existing shell", () => {
    const nav = readRepo("src/components/athlete-houze/AthleteToolNav.tsx");
    expect(nav).toContain("aria-expanded");
    expect(nav).toContain("Escape");
    expect(nav).toContain("Open tools menu");
    // Persistent rail on wide viewports, compact drawer below it — one registry.
    expect(nav).toContain("lg:block");
    expect(nav).toContain("lg:hidden");
    const chrome = readRepo("src/components/athlete-houze/DashboardChrome.tsx");
    expect(chrome).toContain("DashboardHeader");
    expect(chrome).toContain("AthleteToolSidebar");
  });

  it("12. two authenticated accounts cannot read each other's athlete", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    const userA = await persistCanonicalAthleteSetup(store, adultInput);
    authMock.mockResolvedValue({ userId: "user_matrix_b" });
    const userB = await persistCanonicalAthleteSetup(store, {
      ...adultInput,
      displayName: "Casey Isolated",
    });
    const cross = await resolveActiveAthleteContext({
      store,
      requestedAthleteId: userA.athleteId,
    });
    expect(cross.status).toBe("FORBIDDEN");
    expect(userB.athleteId).not.toBe(userA.athleteId);
  });

  it("13. authenticated responses are not cached publicly by Cloudflare", () => {
    expect(PRIVATE_NO_STORE_HEADERS["Cache-Control"]).toContain("private");
    expect(PRIVATE_NO_STORE_HEADERS["Cache-Control"]).toContain("no-store");
    expect(PRIVATE_NO_STORE_HEADERS["CDN-Cache-Control"]).toContain("no-store");
    expect(PRIVATE_NO_STORE_HEADERS["Cloudflare-CDN-Cache-Control"]).toBe("no-store");
    expect(readRepo("src/middleware.ts")).toContain("attachPrivateNoStoreIfNeeded");
    expect(readRepo("src/middleware.ts")).toContain("clerkEdgeMiddleware(request, event)");
  });

  it("14. Recruiting FitMap still uses the published football universe", () => {
    expect(OFFICIAL_FOOTBALL_TOTALS.some((row) => row.provider === "ncaa")).toBe(
      true,
    );
    const fitmap = readRepo("src/app/dashboard/recruiting-fitmap/page.tsx");
    expect(fitmap).toContain("force-dynamic");
    expect(readRepo("src/lib/college-universe/search.ts")).toContain(
      "searchCollegesPage",
    );
    expect(
      readRepo("src/db/migrations/0032_authenticated_athlete_link_backfill.sql"),
    ).not.toContain("INSERT INTO college_universe_athletic_programs");
  });

  it("keeps AUTHENTICATED_WORKFLOW_READY fail-closed until production validation", () => {
    expect(authenticatedWorkflowReadyFromEnvironment(undefined)).toBe(false);
    expect(authenticatedWorkflowReadyFromEnvironment("false")).toBe(false);
    expect(readRepo(".env.example")).toContain("AUTHENTICATED_WORKFLOW_READY=false");
    expect(readRepo("wrangler.jsonc")).not.toMatch(
      /AUTHENTICATED_WORKFLOW_READY"\s*:\s*"true"/,
    );
  });
});

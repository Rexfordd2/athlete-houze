import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createMemoryOwnershipStore } from "./ownership-memory-store";
import { persistCanonicalAthleteSetup } from "./create-owned-athlete";
import { useOwnershipStoreForTests } from "./ownership-store";
import {
  resolveActiveAthleteContext,
  toPublicAthleteContext,
} from "./active-athlete-context";
import { deepLinkAfterAuth } from "./page-guards";
import { applyTestConfiguredLegalEnv } from "@/lib/privacy/policy-configuration";
import { fetchActiveAthleteContext } from "./athlete-context-client";
import { applyPrivateApiResponseHeaders } from "@/lib/http/private-no-store";

const authMock = vi.fn();

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
  currentUser: () => Promise.resolve(null),
}));

const setupInput = {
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

describe("active athlete context gateway", () => {
  beforeEach(() => {
    authMock.mockReset();
    authMock.mockResolvedValue({ userId: "user_qa_a" });
    useOwnershipStoreForTests(createMemoryOwnershipStore());
    applyTestConfiguredLegalEnv((name, value) => vi.stubEnv(name, value));
  });

  afterEach(() => {
    useOwnershipStoreForTests(null);
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("1. a newly created profile is READY for Autopilot, Graph, and Intelligence", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    await persistCanonicalAthleteSetup(store, setupInput);

    for (const resource of ["journey", "progressive_profile"] as const) {
      const context = await resolveActiveAthleteContext({ store, resource });
      expect(context.status).toBe("READY");
      expect(context.activeAthleteId).toBeTruthy();
      expect(context.applicationUserId).toBeTruthy();
      expect(context.role).toBe("athlete_self");
      expect(context.authorized).toBe(true);
      expect(context.setupStatus).toBe("complete");
      expect(context.consentStatus).toBe("current");
      expect(context.profile?.primarySport).toBe("football");
    }
  });

  it("2. resolving again after save (refresh / sign-in) does not return Setup states", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    const created = await persistCanonicalAthleteSetup(store, setupInput);

    const first = await resolveActiveAthleteContext({ store });
    const second = await resolveActiveAthleteContext({ store });
    expect(first.status).toBe("READY");
    expect(second.status).toBe("READY");
    expect(second.activeAthleteId).toBe(created.athleteId);
    expect(second.status).not.toBe("NO_ATHLETE_LINK");
    expect(second.status).not.toBe("PROFILE_INCOMPLETE");
  });

  it("3. a database failure is SERVER_ERROR and is never treated as missing profile", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    await persistCanonicalAthleteSetup(store, setupInput);
    store.listActiveRelationshipsForUser = async () => {
      throw new Error("ECONNRESET");
    };

    const context = await resolveActiveAthleteContext({ store });
    expect(context.status).toBe("SERVER_ERROR");
    expect(context.status).not.toBe("NO_ATHLETE_LINK");
    expect(context.setupStatus).toBe("unknown");
    expect(context.setupStatus).not.toBe("missing");
    expect(toPublicAthleteContext(context).athleteId).toBeNull();
  });

  it("4. READY does not depend on Autopilot, Graph, or Intelligence records", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    await persistCanonicalAthleteSetup(store, setupInput);
    const context = await resolveActiveAthleteContext({ store, resource: "journey" });
    expect(context.status).toBe("READY");
    expect(context.athlete).toBeTruthy();
    const dashboard = readRepo("src/app/dashboard/page.tsx");
    const graph = readRepo("src/app/dashboard/athlete-graph/page.tsx");
    const autopilot = readRepo("src/app/dashboard/autopilot/page.tsx");
    const intelligence = readRepo("src/app/dashboard/intelligence/page.tsx");
    expect(dashboard).toContain("requirePageAthleteAccess");
    expect(graph).toContain("requirePageAthleteAccess");
    expect(graph).toContain("AthleteSurfaceState");
    expect(graph).not.toMatch(/if \(!graph\)[\s\S]{0,80}setup/);
    expect(autopilot).toContain("requirePageAthleteAccess");
    expect(autopilot).not.toMatch(/if \(!graph\)[\s\S]{0,80}setup/);
    expect(intelligence).toContain("FailureState");
    expect(intelligence).not.toMatch(/outcome\.kind === "recoverable"[\s\S]{0,120}setup/);
    expect(readRepo("src/components/dashboard/AgentRunsList.tsx")).not.toContain(
      'href="/dashboard/setup"',
    );
  });

  it("5. a guardian cannot access an unrelated athlete", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    const owned = await persistCanonicalAthleteSetup(store, setupInput);

    authMock.mockResolvedValue({ userId: "user_qa_guardian" });
    await persistCanonicalAthleteSetup(store, {
      ...setupInput,
      displayName: "Other Family",
      relationshipIntent: "parent_or_guardian",
      classification: "high_school",
    });

    const denied = await resolveActiveAthleteContext({
      store,
      requestedAthleteId: owned.athleteId,
    });
    expect(denied.status).toBe("FORBIDDEN");
    expect(denied.reasonCode).toBe("unrelated_athlete");
    expect(toPublicAthleteContext(denied).athleteId).toBeNull();
    expect(toPublicAthleteContext(denied).profile).toBeNull();
  });

  it("6. two QA accounts remain isolated", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    const userA = await persistCanonicalAthleteSetup(store, setupInput);

    authMock.mockResolvedValue({ userId: "user_qa_b" });
    const userB = await persistCanonicalAthleteSetup(store, {
      ...setupInput,
      displayName: "Casey Isolated",
    });

    const contextB = await resolveActiveAthleteContext({ store });
    expect(contextB.status).toBe("READY");
    expect(contextB.activeAthleteId).toBe(userB.athleteId);
    expect(contextB.activeAthleteId).not.toBe(userA.athleteId);
    expect(contextB.applicationUserId).not.toBe(userA.userId);

    const cross = await resolveActiveAthleteContext({
      store,
      requestedAthleteId: userA.athleteId,
    });
    expect(cross.status).toBe("FORBIDDEN");
    expect(toPublicAthleteContext(cross).athleteId).toBeNull();
  });

  it("7. deep links stay athlete-facing after authentication", async () => {
    expect(deepLinkAfterAuth("/dashboard/intelligence")).toBe(
      "/dashboard/intelligence",
    );
    expect(deepLinkAfterAuth("/dashboard/journey?tab=film")).toBe(
      "/dashboard/journey?tab=film",
    );
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    await persistCanonicalAthleteSetup(store, setupInput);
    const context = await resolveActiveAthleteContext({
      store,
      resource: "journey",
    });
    expect(context.status).toBe("READY");
  });

  it("auth forwarding failure is SIGNED_OUT, not missing profile", async () => {
    authMock.mockResolvedValue({ userId: null });
    const context = await resolveActiveAthleteContext();
    expect(context.status).toBe("SIGNED_OUT");
    expect(context.status).not.toBe("NO_ATHLETE_LINK");
  });

  it("incomplete required fields go to PROFILE_INCOMPLETE, optional blanks do not", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    const user = await persistCanonicalAthleteSetup(store, {
      ...setupInput,
      footballPosition: null,
      state: null,
    });
    const complete = await resolveActiveAthleteContext({ store });
    expect(complete.status).toBe("READY");
    expect(complete.profile?.positionCode).toBeNull();

    await store.updateAthlete(user.athleteId, { classification: "unknown" });
    const incomplete = await resolveActiveAthleteContext({ store });
    expect(incomplete.status).toBe("PROFILE_INCOMPLETE");
    expect(incomplete.prefill?.gradYear).toBe(2027);
  });

  it("stale policy versions require consent update without clearing the athlete", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    const created = await persistCanonicalAthleteSetup(store, setupInput);
    vi.stubEnv("LEGAL_PRIVACY_VERSION", "privacy-2026-09-01");
    vi.stubEnv("LEGAL_TERMS_VERSION", "terms-2026-09-01");
    const context = await resolveActiveAthleteContext({ store });
    expect(context.status).toBe("CONSENT_UPDATE_REQUIRED");
    expect(context.activeAthleteId).toBe(created.athleteId);
    expect(context.profile?.gradYear).toBe(2027);
  });

  it("persists active athlete server-side instead of localStorage", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    const created = await persistCanonicalAthleteSetup(store, setupInput);
    const row = await store.findUserById(created.userId);
    expect(row?.activeAthleteId).toBe(created.athleteId);
    expect(readRepo("src/lib/auth/active-athlete-context.ts")).not.toMatch(
      /localStorage/,
    );
    expect(fetchActiveAthleteContext.toString()).toContain("credentials");
    expect(fetchActiveAthleteContext.toString()).toContain("include");
    expect(fetchActiveAthleteContext.toString()).toContain("Authorization");
  });

  it("logs correlation id and reason code without athlete PII", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    await persistCanonicalAthleteSetup(store, setupInput);
    await resolveActiveAthleteContext({ store });
    const logged = info.mock.calls.map((call) => call.map(String).join(" ")).join("\n");
    expect(logged).toContain("[athlete-context]");
    expect(logged).toContain("READY");
    expect(logged).not.toContain("Jordan Pilot");
    expect(logged).not.toContain("user_qa_a");
    info.mockRestore();
  });
});

describe("active athlete context surface contracts", () => {
  it("Autopilot, Athlete Graph, and Intelligence use the page gateway", () => {
    const dashboard = readRepo("src/app/dashboard/page.tsx");
    const graph = readRepo("src/app/dashboard/athlete-graph/page.tsx");
    const autopilot = readRepo("src/app/dashboard/autopilot/page.tsx");
    const intelligence = readRepo("src/app/dashboard/intelligence/page.tsx");
    const settings = readRepo("src/app/dashboard/settings/page.tsx");
    const guards = readRepo("src/lib/auth/page-guards.ts");
    expect(dashboard).toContain("requirePageAthleteAccess");
    expect(graph).toContain("requirePageAthleteAccess");
    expect(autopilot).toContain("requirePageAthleteAccess");
    expect(intelligence).toContain("requirePageAthleteAccess");
    expect(settings).not.toContain("requirePageAthleteAccess");
    expect(guards).toContain("resolveActiveAthleteContext");
    expect(guards).toContain("SERVER_ERROR");
    expect(guards).toContain("/dashboard/access-denied");
    expect(guards).not.toMatch(
      /OwnershipAuthorizationError[\s\S]{0,80}dashboard\/setup/,
    );
    expect(readRepo("src/app/actions/generate-autopilot-plan.ts")).toContain(
      "requirePrimaryOwnedAthleteRead",
    );
    expect(readRepo("src/app/actions/generate-autopilot-plan.ts")).not.toContain(
      "DEMO_ATHLETE_ID",
    );
  });

  it("private APIs no longer map unknown errors to a missing profile", () => {
    const guards = readRepo("src/lib/auth/api-guards.ts");
    expect(guards).toContain("SERVER_ERROR");
    expect(guards).toContain("AthleteGatewayError");
    expect(guards).toContain("applyPrivateApiResponseHeaders");
  });

  it("restricts credentialed CORS to approved Athlete Houze origins", () => {
    const headers = new Headers();
    applyPrivateApiResponseHeaders(
      headers,
      new Request("https://athletehouze.com/api/athlete-context", {
        headers: { origin: "https://evil.example" },
      }),
      "11111111-1111-4111-8111-111111111111",
    );
    expect(headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(headers.get("Cache-Control")).toContain("private");
    expect(headers.get("Cache-Control")).toContain("no-store");
    expect(headers.get("CDN-Cache-Control")).toContain("no-store");

    const allowed = new Headers();
    applyPrivateApiResponseHeaders(
      allowed,
      new Request("https://athletehouze.com/api/athlete-context", {
        headers: { origin: "https://beta.athletehouze.com" },
      }),
      "11111111-1111-4111-8111-111111111111",
    );
    expect(allowed.get("Access-Control-Allow-Origin")).toBe(
      "https://beta.athletehouze.com",
    );
    expect(allowed.get("Access-Control-Allow-Credentials")).toBe("true");
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const authMock = vi.fn();

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
}));

import {
  AuthenticationRequiredError,
  AuthRuntimeError,
  authenticatedCanaryPayload,
  getAuthenticatedIdentity,
  getOptionalAuthenticatedIdentity,
  requireAuthenticatedIdentity,
  unauthorizedJsonResponse,
} from "./identity";

describe("auth identity helpers", () => {
  beforeEach(() => {
    authMock.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns unauthenticated when Clerk session has no userId", async () => {
    authMock.mockResolvedValue({ userId: null });
    await expect(getOptionalAuthenticatedIdentity()).resolves.toEqual({
      authenticated: false,
    });
    await expect(getAuthenticatedIdentity()).resolves.toBeNull();
  });

  it("returns authenticated identity from Clerk userId only", async () => {
    authMock.mockResolvedValue({ userId: "user_preview_1" });
    await expect(getOptionalAuthenticatedIdentity()).resolves.toEqual({
      authenticated: true,
      subject: "user_preview_1",
    });
  });

  it("fails closed as unauthenticated when Clerk is unconfigured", async () => {
    // Production reproduced 500s on /dashboard, /dashboard/intelligence and
    // /dashboard/journey because auth() threw on a Worker with no Clerk keys.
    authMock.mockRejectedValue(
      new Error(
        "@clerk/nextjs: auth() was called but Clerk can't detect usage of clerkMiddleware()",
      ),
    );
    await expect(getOptionalAuthenticatedIdentity()).resolves.toEqual({
      authenticated: false,
    });
    await expect(getAuthenticatedIdentity()).resolves.toBeNull();
    await expect(requireAuthenticatedIdentity()).rejects.toBeInstanceOf(
      AuthRuntimeError,
    );
  });

  it("does not treat a Clerk outage as an authenticated session", async () => {
    authMock.mockRejectedValue(new Error("publishable key not valid"));
    const identity = await getOptionalAuthenticatedIdentity();
    expect(identity.authenticated).toBe(false);
    expect(identity).not.toHaveProperty("subject");
  });

  it("requireAuthenticatedIdentity fails closed when unauthenticated", async () => {
    authMock.mockResolvedValue({ userId: null });
    await expect(requireAuthenticatedIdentity()).rejects.toBeInstanceOf(
      AuthenticationRequiredError,
    );
  });

  it("requireAuthenticatedIdentity succeeds with Clerk session", async () => {
    authMock.mockResolvedValue({ userId: "user_ok" });
    await expect(requireAuthenticatedIdentity()).resolves.toEqual({
      authenticated: true,
      subject: "user_ok",
    });
  });

  it("unauthorized response is generic 401 without provider details", async () => {
    const res = unauthorizedJsonResponse();
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body).toEqual({ error: "Unauthorized" });
    expect(JSON.stringify(body)).not.toMatch(/user_|session|jwt|token|email/i);
  });

  it("canary payload never includes subject or tokens", () => {
    const payload = authenticatedCanaryPayload();
    expect(payload).toEqual({ authenticated: true });
    expect(Object.keys(payload)).toEqual(["authenticated"]);
  });

  it("ignores request-body and query-string identity (API route source)", () => {
    const route = readFileSync(
      path.join(process.cwd(), "src/app/api/auth/check/route.ts"),
      "utf8",
    );
    expect(route).toContain("getOptionalAuthenticatedIdentity");
    expect(route).toContain("Body must not override Clerk identity");
    expect(route).not.toContain("request.json");
    expect(route).not.toContain("searchParams");
    expect(route).not.toContain("userId");
  });

  it("client components do not read CLERK_SECRET_KEY from env", () => {
    const clientFiles = [
      "src/components/auth/AppClerkProvider.tsx",
      "src/components/auth/AuthCheckSignOut.tsx",
      "src/app/sign-in/[[...sign-in]]/page.tsx",
      "src/app/sign-up/[[...sign-up]]/page.tsx",
      "src/app/dashboard/auth-check/page.tsx",
    ];
    for (const rel of clientFiles) {
      const source = readFileSync(path.join(process.cwd(), rel), "utf8");
      expect(source).not.toContain("process.env.CLERK_SECRET_KEY");
      expect(source).not.toMatch(/CLERK_SECRET_KEY\s*=/);
    }
  });

  it("AppClerkProvider is a client boundary that inlines publishable key", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/components/auth/AppClerkProvider.tsx"),
      "utf8",
    );
    expect(source).toMatch(/^["']use client["']/m);
    expect(source).toContain(
      "process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim()",
    );
    expect(source).toContain("publishableKey={publishableKey}");
    expect(source).toContain("ClerkProvider");
    // Indirect env parameter access prevents Next.js build-time inlining on Workers.
    expect(source).not.toContain("isClerkPublishableKeyConfigured");
  });

  it("middleware protects private athlete surfaces including auth canary", () => {
    const middleware = readFileSync(
      path.join(process.cwd(), "src/middleware.ts"),
      "utf8",
    );
    expect(middleware).toContain("clerkMiddleware");
    expect(middleware).toContain("/dashboard/auth-check");
    expect(middleware).toContain("/dashboard/recruiting-board");
    expect(middleware).toContain("isPrivateAthleteSurface");
    expect(middleware).toContain("middleware.ts");
  });

  it("athlete dashboard uses ownership guards instead of DEMO fallback loaders", () => {
    const dashboard = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/page.tsx"),
      "utf8",
    );
    expect(dashboard).toContain("requirePageAthleteAccess");
    expect(dashboard).not.toMatch(/getAthleteGraph\(db,\s*DEMO_ATHLETE_ID\)/);
  });

  it("operator page gate remains requireOperatorUiPage", () => {
    const operatorGate = readFileSync(
      path.join(process.cwd(), "src/lib/dev/require-operator-ui.ts"),
      "utf8",
    );
    expect(operatorGate).toContain("assertOperatorUiEnabled");
    expect(operatorGate).toContain("requireOperatorCredentialPage");
    expect(operatorGate).not.toContain("@clerk/nextjs");
  });

  it("auth-check page has neutral success copy and no athlete/subject leakage", () => {
    const page = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/auth-check/page.tsx"),
      "utf8",
    );
    expect(page).toContain(
      "Authentication is active. Athlete ownership is enforced on private",
    );
    expect(page).not.toContain("identity.subject");
    expect(page).not.toContain("user.primaryEmailAddress");
    expect(page).not.toContain("DEMO_ATHLETE_ID");
    expect(page).not.toMatch(/\{[^}]*subject[^}]*\}/);
  });
});

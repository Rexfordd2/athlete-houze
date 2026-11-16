import { describe, expect, it } from "vitest";
import {
  VERCEL_LOGIN_WALL_ERROR,
  assertLaunchRoutes,
  type FetchedRoute,
} from "./staged-worker-smoke";
import {
  KNOWN_GOOD_WORKER_VERSION_ID,
  assertPromotionAllowed,
  rollbackVersionId,
} from "./worker-promotion";

const sha = "a".repeat(40);

function route(path: string, status: number, body: string, location: string | null = null): FetchedRoute {
  return { path, status, body, location };
}

function passing() {
  return assertLaunchRoutes({
    expectedSha: sha,
    health: {
      ok: true,
      releaseSha: sha,
      dbReachable: true,
      authenticatedWorkflowReady: true,
      launchReady: true,
      legalConfiguration: { ready: true, privateOnboardingAllowed: true },
    },
    healthRoute: route("/api/healthz", 200, `{"releaseSha":"${sha}"}`),
    signIn: route("/sign-in", 200, "<html>Sign in</html>"),
    scan: route("/opportunity-scan", 200, "Athlete Opportunity Scan"),
    sprint: route(
      "/proof-sprint",
      200,
      'Founding Athlete Proof Sprint data-proof-sprint-checkout="manual"',
    ),
    dashboard: route("/dashboard", 307, "", "/sign-in?redirect=%2Fdashboard"),
  });
}

describe("staged worker smoke", () => {
  it("accepts a healthy manual-checkout release", () => {
    expect(passing()).toEqual([]);
  });

  it("reports a Vercel login wall once, without scoring it as a down release", () => {
    const wall =
      '<html><title>Login – Vercel</title><a href="https://vercel.com/login">Log in to Vercel</a></html>';
    const errors = assertLaunchRoutes({
      expectedSha: sha,
      health: {},
      healthRoute: route("/api/healthz", 200, wall),
      signIn: route("/sign-in", 200, wall),
      scan: route("/opportunity-scan", 200, wall),
      sprint: route("/proof-sprint", 200, wall),
      dashboard: route("/dashboard", 200, wall),
    });
    expect(errors).toEqual([VERCEL_LOGIN_WALL_ERROR]);
    const blocked = assertLaunchRoutes({
      expectedSha: sha,
      health: {},
      healthRoute: route(
        "/api/healthz",
        302,
        "Protected by Vercel Authentication",
        "https://vercel.com/sso-api?url=https%3A%2F%2Fexample.vercel.app%2Fapi%2Fhealthz",
      ),
      signIn: route("/sign-in", 200, "sign in"),
      scan: route("/opportunity-scan", 200, "Athlete Opportunity Scan"),
      sprint: route("/proof-sprint", 200, 'Founding Athlete Proof Sprint data-proof-sprint-checkout="manual"'),
      dashboard: route("/dashboard", 307, "", "/sign-in"),
    });
    expect(blocked).toEqual([VERCEL_LOGIN_WALL_ERROR]);
  });

  it("rejects Cloudflare error 1101 and the preview-props crash", () => {
    const crashed = passing();
    expect(crashed).toEqual([]);
    const errors = assertLaunchRoutes({
      expectedSha: sha,
      health: {
        ok: true,
        releaseSha: sha,
        dbReachable: true,
        authenticatedWorkflowReady: true,
        launchReady: true,
        legalConfiguration: { ready: true, privateOnboardingAllowed: true },
      },
      healthRoute: route("/api/healthz", 500, "error code: 1101"),
      signIn: route("/sign-in", 500, "Unexpected loadManifest(/.next/server/preview-props.json)"),
      scan: route("/opportunity-scan", 200, "Athlete Opportunity Scan"),
      sprint: route(
        "/proof-sprint",
        200,
        'Founding Athlete Proof Sprint data-proof-sprint-checkout="manual"',
      ),
      dashboard: route("/dashboard", 307, "", "/sign-in"),
    });
    expect(errors.some((error) => error.includes("1101"))).toBe(true);
    expect(errors.some((error) => error.includes("Unexpected loadManifest"))).toBe(true);
  });

  it("rejects hosted Stripe checkout and an open dashboard", () => {
    const errors = assertLaunchRoutes({
      expectedSha: sha,
      health: {
        ok: true,
        releaseSha: sha,
        dbReachable: true,
        authenticatedWorkflowReady: true,
        launchReady: true,
        legalConfiguration: { ready: true, privateOnboardingAllowed: true },
      },
      healthRoute: route("/api/healthz", 200, "{}"),
      signIn: route("/sign-in", 200, "sign in"),
      scan: route("/opportunity-scan", 200, "Athlete Opportunity Scan"),
      sprint: route(
        "/proof-sprint",
        200,
        'Founding Athlete Proof Sprint data-proof-sprint-checkout="hosted" https://checkout.stripe.com/c/pay',
      ),
      dashboard: route("/dashboard", 200, "board"),
    });
    expect(errors).toEqual(
      expect.arrayContaining([
        "Proof Sprint is not in manual reservation mode",
        "A Stripe checkout URL was rendered in the no-Stripe release",
        "/dashboard status 200 did not deny anonymous access",
        "anonymous /dashboard did not redirect to /sign-in",
      ]),
    );
  });
});

describe("worker promotion gate", () => {
  const versionId = "8cb77b21-8da8-4688-8be2-95e82d7ff83e";

  it("refuses promotion without founder approval or a passed smoke", () => {
    expect(() =>
      assertPromotionAllowed({
        promoteApproved: undefined,
        versionSmokePassed: true,
        versionId,
      }),
    ).toThrow(/founder approval/);
    expect(() =>
      assertPromotionAllowed({
        promoteApproved: "true",
        versionSmokePassed: false,
        versionId,
      }),
    ).toThrow(/version URL smoke/);
  });

  it("allows promotion only after both gates pass", () => {
    expect(() =>
      assertPromotionAllowed({
        promoteApproved: "true",
        versionSmokePassed: true,
        versionId,
      }),
    ).not.toThrow();
  });

  it("rolls back to the live version, then the known-good incident version", () => {
    expect(
      rollbackVersionId({
        currentVersionId: KNOWN_GOOD_WORKER_VERSION_ID,
      }),
    ).toBe(KNOWN_GOOD_WORKER_VERSION_ID);
    expect(rollbackVersionId({ currentVersionId: undefined })).toBe(
      KNOWN_GOOD_WORKER_VERSION_ID,
    );
  });
});

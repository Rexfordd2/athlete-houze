import { describe, expect, it } from "vitest";
import { buildExternalAppsView, callbackResultMessage } from "./view";

const readyEnv = {
  POLAR_CLIENT_ID: "a",
  POLAR_CLIENT_SECRET: "b",
  EXTERNAL_OAUTH_REDIRECT_BASE: "https://athletehouze.com",
  EXTERNAL_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString("base64"),
};

describe("buildExternalAppsView", () => {
  it("shows built apps as cards and the rest as coming later", () => {
    const view = buildExternalAppsView({ athleteClassification: "adult", connections: [], env: {} });
    const ids = view.cards.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(["hudl", "maxpreps", "opendorse", "ovr", "ncaa_eligibility", "polar", "whoop"]));
    expect(ids).not.toContain("strava");
    expect(view.planned.map((p) => p.id)).toContain("oura");
    expect(view.planned.map((p) => p.id)).not.toContain("strava");
  });

  it("blocks wearables for high-school athletes but not uploads", () => {
    const view = buildExternalAppsView({ athleteClassification: "high_school", connections: [], env: readyEnv });
    const polar = view.cards.find((c) => c.id === "polar")!;
    const ovr = view.cards.find((c) => c.id === "ovr")!;
    expect(polar.blocked.oauth_connect).toMatch(/adult/);
    expect(ovr.blocked.file_import).toBeNull();
  });

  it("reports whether each sign-in is switched on, without env values", () => {
    const view = buildExternalAppsView({ athleteClassification: "adult", connections: [], env: readyEnv });
    expect(view.cards.find((c) => c.id === "polar")?.oauthReady).toBe(true);
    expect(view.cards.find((c) => c.id === "whoop")?.oauthReady).toBe(false);
    expect(JSON.stringify(view)).not.toContain(readyEnv.POLAR_CLIENT_SECRET + '"');
    expect(JSON.stringify(view)).not.toContain(readyEnv.EXTERNAL_TOKEN_ENCRYPTION_KEY);
  });

  it("attaches the athlete's saved link to its card", () => {
    const view = buildExternalAppsView({
      athleteClassification: "adult",
      env: {},
      connections: [
        {
          provider: "hudl",
          status: "self_reported",
          reference: "https://www.hudl.com/profile/1/x",
          kind: "profile_link",
          verifiedByHouze: false,
          consentedAt: null,
          lastSyncAt: null,
          lastSyncStatus: null,
          lastErrorCode: null,
        },
      ],
    });
    expect(view.cards.find((c) => c.id === "hudl")?.connection?.reference).toContain("hudl.com");
  });
});

describe("callbackResultMessage", () => {
  it("words known results and ignores unknown apps", () => {
    expect(callbackResultMessage("whoop", "connected")).toMatch(/^WHOOP connected/);
    expect(callbackResultMessage("polar", "weird")).toMatch(/^Polar couldn't be connected/);
    expect(callbackResultMessage("hudl", "connected")).toBeNull();
    expect(callbackResultMessage(undefined, "connected")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import {
  EXTERNAL_PROVIDERS,
  EXTERNAL_PROVIDER_IDS,
  evaluateConnectEligibility,
  externalSourceKey,
  getExternalProvider,
  providersWithPath,
} from "./catalog";

describe("external provider catalog", () => {
  it("has one entry per id, with a source key under ext:", () => {
    expect(EXTERNAL_PROVIDERS.map((p) => p.id).sort()).toEqual([...EXTERNAL_PROVIDER_IDS].sort());
    expect(externalSourceKey("ovr")).toBe("ext:ovr");
  });

  it("offers only paths that are built today", () => {
    expect(providersWithPath("oauth_connect").map((p) => p.id).sort()).toEqual(["polar", "whoop"]);
    expect(providersWithPath("self_reported_id").map((p) => p.id)).toEqual(["ncaa_eligibility"]);
    expect(getExternalProvider("strava")?.notPlanned).toBeTruthy();
    expect(getExternalProvider("strava")?.houzePaths).toEqual([]);
  });

  it("keeps wearable health data adult-only", () => {
    const whoop = getExternalProvider("whoop")!;
    expect(evaluateConnectEligibility({ provider: whoop, path: "oauth_connect", athleteClassification: "high_school" }))
      .toEqual({ ok: false, reason: "health_data_adult_only" });
    expect(evaluateConnectEligibility({ provider: whoop, path: "oauth_connect", athleteClassification: "adult" }))
      .toEqual({ ok: true });
  });

  it("lets a high-school athlete import stats and save links", () => {
    const maxpreps = getExternalProvider("maxpreps")!;
    expect(evaluateConnectEligibility({ provider: maxpreps, path: "file_import", athleteClassification: "high_school" }))
      .toEqual({ ok: true });
    expect(evaluateConnectEligibility({ provider: maxpreps, path: "oauth_connect", athleteClassification: "adult" }))
      .toEqual({ ok: false, reason: "path_not_available" });
  });

  it("refuses providers that are not planned", () => {
    const strava = getExternalProvider("strava")!;
    expect(evaluateConnectEligibility({ provider: strava, path: "oauth_connect", athleteClassification: "adult" }))
      .toEqual({ ok: false, reason: "not_planned" });
  });
});

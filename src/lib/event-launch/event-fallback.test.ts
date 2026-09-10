import { describe, expect, it } from "vitest";
import {
  EVENT_FALLBACK_LABEL,
  EVENT_FALLBACK_ROUTES,
  EVENT_PRODUCTION_ORIGIN,
  SYNTHETIC_DEMO_ACCOUNT_LABEL,
  UNFINISHED_INTEGRATIONS,
  eventFallbackDisclaimer,
  isLiveIntegrationClaim,
} from "./event-fallback";

describe("event demonstration fallback labels", () => {
  it("keeps the production origin on athletehouze.com", () => {
    expect(EVENT_PRODUCTION_ORIGIN).toBe("https://athletehouze.com");
  });

  it("labels the fallback and synthetic account as demonstration-only", () => {
    expect(EVENT_FALLBACK_LABEL).toMatch(/not a live GameSpeed or Ledger/i);
    expect(SYNTHETIC_DEMO_ACCOUNT_LABEL).toMatch(/not a real athlete/i);
  });

  it("uses already-public routes and never names a Connected integration", () => {
    const hrefs = EVENT_FALLBACK_ROUTES.map((route) => route.href);
    expect(hrefs).toEqual([
      "/opportunity-scan",
      "/experience",
      "/football",
      "/portfolio-preview",
      "/proof-sprint",
    ]);
    for (const route of EVENT_FALLBACK_ROUTES) {
      expect(isLiveIntegrationClaim(`${route.title} ${route.purpose}`)).toBe(
        false,
      );
    }
  });

  it("keeps GameSpeed and Ledger out of Connected until real binding exists", () => {
    expect(
      UNFINISHED_INTEGRATIONS.map((item) => item.name).sort(),
    ).toEqual(["Athlete Ledger / NIL Roster", "GameSpeed"]);
    for (const item of UNFINISHED_INTEGRATIONS) {
      expect(item.liveStatus).toMatch(/not Connected|Disabled/i);
      expect(isLiveIntegrationClaim(`${item.name} ${item.liveStatus}`)).toBe(
        false,
      );
    }
  });

  it("disclaimer refuses recruiting promises and live integration claims", () => {
    const text = eventFallbackDisclaimer();
    expect(text).toContain(EVENT_FALLBACK_LABEL);
    expect(text).toContain(SYNTHETIC_DEMO_ACCOUNT_LABEL);
    expect(text).toMatch(/GameSpeed is not Connected/);
    expect(text).toMatch(/Athlete Ledger is not Connected/);
    expect(text).not.toMatch(/will get recruited|scholarship guaranteed/i);
    expect(isLiveIntegrationClaim(text)).toBe(false);
    expect(
      isLiveIntegrationClaim("GameSpeed is Connected for this athlete"),
    ).toBe(true);
  });
});

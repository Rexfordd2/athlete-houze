import { describe, expect, it } from "vitest";
import {
  normalizeAdditionalSports,
  recruitingCatalogNotice,
  shortlistTitle,
  sportDisplayName,
  sportExample,
} from "./customer-sports";

describe("customer sports", () => {
  it("keeps five sports and does not relabel them as football", () => {
    for (const code of ["basketball", "soccer", "track-and-field", "baseball"] as const) {
      expect(sportDisplayName(code)).not.toMatch(/football/i);
      expect(shortlistTitle(code)).not.toMatch(/^Football/);
      expect(sportExample(code)).toBeTruthy();
    }
    expect(sportDisplayName("football")).toBe("Football");
    expect(sportDisplayName("other")).toBe("Other");
    expect(sportDisplayName(null)).toBe("Choose your sport");
    expect(sportDisplayName("lacrosse")).toBe("Choose your sport");
  });

  it("drops the primary sport and unknown codes from additional sports", () => {
    expect(
      normalizeAdditionalSports("basketball", [
        "basketball",
        "soccer",
        "not-a-sport",
        "track-and-field",
      ]),
    ).toEqual(["soccer", "track-and-field"]);
  });

  it("states football catalog limits without assigning football to other sports", () => {
    expect(recruitingCatalogNotice("soccer")).toMatch(/Soccer/);
    expect(recruitingCatalogNotice("soccer")).toMatch(/Football program facts stay labeled football/);
    expect(recruitingCatalogNotice("football")).toMatch(/^Football programs/);
  });
});

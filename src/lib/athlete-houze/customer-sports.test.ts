import { describe, expect, it } from "vitest";
import {
  normalizeAdditionalSports,
  recruitingCatalogNotice,
  shortlistTitle,
  sportDisplayName,
  sportExample,
  sportRoleLabel,
  storedSportLabel,
} from "./customer-sports";

describe("customer sports", () => {
  it("keeps collegiate sports and does not relabel them as football", () => {
    for (const code of [
      "basketball",
      "soccer",
      "track-and-field",
      "baseball",
      "volleyball",
      "softball",
      "swimming-and-diving",
      "tennis",
      "golf",
      "wrestling",
      "cross-country",
      "lacrosse",
      "gymnastics",
      "water-polo",
      "rowing",
    ] as const) {
      expect(sportDisplayName(code)).not.toMatch(/football/i);
      expect(shortlistTitle(code)).not.toMatch(/^Football/);
      expect(sportExample(code)).toBeTruthy();
    }
    expect(sportDisplayName("football")).toBe("Football");
    expect(sportDisplayName("other")).toBe("Other sport");
    expect(sportDisplayName(null)).toBe("Choose your sport");
    expect(sportDisplayName("quidditch")).toBe("Choose your sport");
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

  it("keeps a missing sport unlabeled in catalog copy and stored records", () => {
    for (const code of [null, undefined, "", "quidditch"]) {
      expect(recruitingCatalogNotice(code)).toMatch(/not labeled with a sport/);
      expect(recruitingCatalogNotice(code)).not.toMatch(/Choose your sport uses/);
      expect(recruitingCatalogNotice(code)).not.toMatch(/^Football programs/);
      expect(storedSportLabel(code)).toBeNull();
    }
    expect(storedSportLabel("football")).toBe("Football");
    expect(storedSportLabel("basketball")).toBe("Basketball");
    expect(storedSportLabel("track-and-field")).toBe("Track and field");
    expect(storedSportLabel("other")).toBe("Other sport");
    expect(sportRoleLabel("wrestling")).toMatch(/Weight class/);
    expect(sportRoleLabel("swimming-and-diving")).toMatch(/Discipline/);
    expect(sportRoleLabel("golf")).toBeNull();
    expect(recruitingCatalogNotice("volleyball")).not.toMatch(/volleyball recruiting database/i);
    expect(normalizeAdditionalSports("volleyball", ["softball", "football"])).toEqual([
      "football",
      "softball",
    ]);
    expect(normalizeAdditionalSports(null, ["soccer"])).toEqual(["soccer"]);
  });
});

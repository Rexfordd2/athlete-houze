import { describe, expect, it } from "vitest";
import {
  acknowledgementsMatchCurrentPolicies,
  CANONICAL_SETUP_FIELD_ORDER,
  evaluateCanonicalSetupSafeguards,
  isCanonicalOptionalFieldIncomplete,
  mapLegacyIntakeToCanonical,
  positionsForSport,
  setupValidationMessage,
  validateCanonicalSetupPayload,
} from "./canonical-setup-schema";

describe("canonical setup schema", () => {
  it("accepts a complete new-athlete payload in canonical field order", () => {
    const parsed = validateCanonicalSetupPayload({
      intent: "save_profile",
      relationshipIntent: "athlete_self",
      classification: "adult",
      primarySport: "football",
      position: "WR",
      gradYear: 2027,
      state: "TX",
      legalAcknowledged: true,
    });
    expect(parsed.success).toBe(true);
    expect(CANONICAL_SETUP_FIELD_ORDER).toEqual([
      "relationshipIntent",
      "classification",
      "primarySport",
      "additionalSports",
      "position",
      "gradYear",
      "state",
      "legalAcknowledged",
    ]);
  });

  it("treats blank optional position and state as complete, not missing", () => {
    const parsed = validateCanonicalSetupPayload({
      intent: "save_profile",
      relationshipIntent: "athlete_self",
      classification: "adult",
      primarySport: "football",
      position: "",
      gradYear: 2027,
      state: "",
      legalAcknowledged: true,
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    if (parsed.data.intent !== "save_profile") return;
    expect(parsed.data.position).toBeNull();
    expect(parsed.data.state).toBeNull();
    expect(isCanonicalOptionalFieldIncomplete("position", "")).toBe(false);
    expect(isCanonicalOptionalFieldIncomplete("state", null)).toBe(false);
  });

  it("returns a validation error for an invalid graduation year", () => {
    const parsed = validateCanonicalSetupPayload({
      intent: "save_profile",
      relationshipIntent: "athlete_self",
      classification: "adult",
      primarySport: "football",
      gradYear: 1999,
      legalAcknowledged: true,
    });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    expect(setupValidationMessage(parsed.error)).toMatch(/year|2040|2000|greater|less/i);
  });

  it("accepts parent or guardian relationship without converting it to athlete_self", () => {
    const parsed = validateCanonicalSetupPayload({
      intent: "save_profile",
      relationshipIntent: "parent_or_guardian",
      classification: "high_school",
      primarySport: "football",
      gradYear: 2028,
      legalAcknowledged: true,
      displayName: "Guardian's Athlete",
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success || parsed.data.intent !== "save_profile") return;
    expect(parsed.data.relationshipIntent).toBe("parent_or_guardian");
    expect(parsed.data.addAthlete).toBe(false);
  });

  it("requires the athlete's name on a guardian payload", () => {
    const parsed = validateCanonicalSetupPayload({
      intent: "save_profile",
      relationshipIntent: "parent_or_guardian",
      classification: "high_school",
      primarySport: "volleyball",
      gradYear: 2028,
      legalAcknowledged: true,
    });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    expect(setupValidationMessage(parsed.error)).toMatch(/athlete's name/i);
  });

  it("allows add-another-athlete only on the guardian relationship", () => {
    const base = {
      intent: "save_profile",
      classification: "adult",
      primarySport: "tennis",
      gradYear: 2027,
      legalAcknowledged: true,
      displayName: "Second Athlete",
      addAthlete: true,
    };
    expect(
      validateCanonicalSetupPayload({ ...base, relationshipIntent: "parent_or_guardian" }).success,
    ).toBe(true);
    const self = validateCanonicalSetupPayload({ ...base, relationshipIntent: "athlete_self" });
    expect(self.success).toBe(false);
    if (self.success) return;
    expect(setupValidationMessage(self.error)).toMatch(/only a parent or guardian/i);
  });

  it("requires guardian acknowledgment for high-school self-registration", () => {
    const blocked = evaluateCanonicalSetupSafeguards({
      relationshipIntent: "athlete_self",
      classification: "high_school",
      guardianAcknowledged: false,
    });
    expect(blocked.ok).toBe(false);
    const allowed = evaluateCanonicalSetupSafeguards({
      relationshipIntent: "athlete_self",
      classification: "high_school",
      guardianAcknowledged: true,
    });
    expect(allowed.ok).toBe(true);
    const parent = evaluateCanonicalSetupSafeguards({
      relationshipIntent: "parent_or_guardian",
      classification: "high_school",
    });
    expect(parent.ok).toBe(true);
  });

  it("maps legacy recruiting intake onto the canonical model without requiring GPA or film", () => {
    const mapped = mapLegacyIntakeToCanonical({
      athleteNameOptional: "Jordan Pilot",
      position: "QB",
      gradYear: "2027",
      currentLevel: "high_school",
      statesRegions: ["CA", "TX"],
    });
    expect(mapped.displayName).toBe("Jordan Pilot");
    expect(mapped.position).toBe("QB");
    expect(mapped.gradYear).toBe(2027);
    expect(mapped.classification).toBe("high_school");
    expect(mapped.state).toBe("CA");
    expect(mapped.primarySport).toBe("football");
    expect(
      mapLegacyIntakeToCanonical({
        athleteNameOptional: "Alex Kim",
        gradYear: "2028",
        currentLevel: "high_school",
      }).primarySport,
    ).toBe("");
    expect(
      mapLegacyIntakeToCanonical(
        { position: "QB", gradYear: "2028" },
        { primarySport: "basketball" },
      ).primarySport,
    ).toBe("basketball");
    expect(mapped).not.toHaveProperty("gpa");
    expect(mapped).not.toHaveProperty("film");
  });

  it("exposes football positions only for football", () => {
    expect(positionsForSport("football").some((row) => row.value === "WR")).toBe(
      true,
    );
    expect(positionsForSport("volleyball").some((row) => row.value === "WR")).toBe(
      false,
    );
    expect(positionsForSport("volleyball").some((row) => row.value === "SETTER")).toBe(
      true,
    );
    expect(positionsForSport("other")).toEqual([]);
    const parsed = validateCanonicalSetupPayload({
      intent: "save_profile",
      relationshipIntent: "athlete_self",
      classification: "adult",
      primarySport: "wrestling",
      additionalSports: ["volleyball"],
      position: "132",
      gradYear: 2028,
      legalAcknowledged: true,
    });
    expect(parsed.success).toBe(true);
  });

  it("treats a policy-version update payload as consent-only", () => {
    const parsed = validateCanonicalSetupPayload({
      intent: "consent_update",
      legalAcknowledged: true,
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.intent).toBe("consent_update");
  });

  it("detects stale policy acknowledgements without treating optional intake as incomplete", () => {
    expect(
      acknowledgementsMatchCurrentPolicies({
        legalReady: true,
        acknowledgements: [
          { documentType: "privacy", version: "privacy-old" },
          { documentType: "terms", version: "terms-old" },
        ],
        currentPrivacyVersion: "privacy-new",
        currentTermsVersion: "terms-new",
      }),
    ).toBe(false);
    expect(
      acknowledgementsMatchCurrentPolicies({
        legalReady: true,
        acknowledgements: [
          { documentType: "privacy", version: "privacy-new" },
          { documentType: "terms", version: "terms-new" },
        ],
        currentPrivacyVersion: "privacy-new",
        currentTermsVersion: "terms-new",
      }),
    ).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import {
  buildRecruitingBoardPayload,
  getWizardStepFieldErrors,
  RECRUITING_INTAKE_DEFAULTS,
  validateFullIntake,
  validateWizardStep,
} from "./intake-wizard";
import { GPA_BAND_OPTIONS, persistGpaBandValue } from "@/lib/progressive-profile/intake-extras";

const validIntake = {
  ...RECRUITING_INTAKE_DEFAULTS,
  position: "WR",
  gradYear: "2027",
  desiredLevels: ["college_d2"],
  statesRegions: ["TX"],
};

describe("intake wizard", () => {
  it("validates step 1 fields only", () => {
    const errors = getWizardStepFieldErrors(1, RECRUITING_INTAKE_DEFAULTS);
    expect(errors.position).toBeDefined();
    expect(errors.gradYear).toBeDefined();
    expect(errors.desiredLevels).toBeUndefined();
  });

  it("validates step 2 requires levels and states", () => {
    const partial = {
      ...validIntake,
      desiredLevels: [] as string[],
      statesRegions: [] as string[],
    };
    const errors = getWizardStepFieldErrors(2, partial);
    expect(errors.desiredLevels).toBeDefined();
    expect(errors.statesRegions).toBeDefined();
    expect(validateWizardStep(2, partial)).toBe(false);
  });

  it("validates step 3 URL format when provided", () => {
    const withBadUrl = {
      ...validIntake,
      filmLinkOptional: "not-a-url",
    };
    const errors = getWizardStepFieldErrors(3, withBadUrl);
    expect(errors.filmLinkOptional).toContain("https");
    expect(validateWizardStep(3, withBadUrl)).toBe(false);
  });

  it("allows empty optional proof fields on step 3", () => {
    expect(validateWizardStep(3, validIntake)).toBe(true);
  });

  it("accepts every displayed GPA band on step 3", () => {
    for (const option of GPA_BAND_OPTIONS) {
      const academicGpaOptional = persistGpaBandValue(option.value);
      const values = { ...validIntake, academicGpaOptional };

      expect(getWizardStepFieldErrors(3, values)).toEqual({});
      expect(validateWizardStep(3, values)).toBe(true);
    }
  });

  it("blocks private data in notes on step 4", () => {
    const withPhone = {
      ...validIntake,
      notes: "Call me at 555-123-4567",
    };
    const errors = getWizardStepFieldErrors(4, withPhone);
    expect(errors.notes).toContain("private");
    expect(validateWizardStep(4, withPhone)).toBe(false);
  });

  it("builds the API payload without extra fields", () => {
    const payload = buildRecruitingBoardPayload({
      ...validIntake,
      radiusMiles: "",
      academicGpaOptional: "3.5",
      filmLinkOptional: "https://hudl.com/example",
    });

    expect(payload).toEqual({
      athleteNameOptional: "",
      position: "WR",
      gradYear: "2027",
      currentLevel: "high_school",
      desiredLevels: ["college_d2"],
      statesRegions: ["TX"],
      countryPreference: "US",
      footballType: "tackle",
      radiusMiles: undefined,
      academicGpaOptional: "3.5",
      filmLinkOptional: "https://hudl.com/example",
      profileLinkOptional: "",
      urgency: "medium",
      notes: "",
    });
  });

  it("passes full schema validation for a complete intake", () => {
    const result = validateFullIntake({
      ...validIntake,
      filmLinkOptional: "https://hudl.com/example",
      profileLinkOptional: "https://maxpreps.com/example",
      academicGpaOptional: "3.8",
      notes: "Team captain, open to walk-on paths.",
    });
    expect(result.success).toBe(true);
  });
});

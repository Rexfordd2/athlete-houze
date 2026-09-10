import { describe, expect, it } from "vitest";
import {
  EXPECTED_ATHLETE_CHANGED_MESSAGE,
  expectedAthleteMismatch,
} from "./expected-athlete";

describe("expected athlete consistency check", () => {
  it("does not treat a missing client id as authorization", () => {
    expect(expectedAthleteMismatch(undefined, "athlete-b")).toBe(false);
    expect(expectedAthleteMismatch("", "athlete-b")).toBe(false);
  });

  it("detects a form opened for A after B became active", () => {
    expect(expectedAthleteMismatch("athlete-a", "athlete-b")).toBe(true);
    expect(expectedAthleteMismatch("athlete-a", "athlete-a")).toBe(false);
  });

  it("keeps the same copy the identity editor already uses", () => {
    expect(EXPECTED_ATHLETE_CHANGED_MESSAGE).toContain("Nothing was saved");
    expect(EXPECTED_ATHLETE_CHANGED_MESSAGE).toContain("reload");
  });
});

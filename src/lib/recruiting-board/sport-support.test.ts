import { describe, expect, it } from "vitest";
import { CUSTOMER_SPORT_CODES } from "@/lib/athlete-houze/customer-sports";
import { recruitingBoardSupportsSport } from "./sport-support";

describe("recruitingBoardSupportsSport", () => {
  it("supports football, including profiles from before sports were stored", () => {
    expect(recruitingBoardSupportsSport("football")).toBe(true);
    expect(recruitingBoardSupportsSport(" Football ")).toBe(true);
    expect(recruitingBoardSupportsSport(null)).toBe(true);
    expect(recruitingBoardSupportsSport("")).toBe(true);
  });

  it("refuses every other catalog sport", () => {
    const others = CUSTOMER_SPORT_CODES.filter((code) => code !== "football");
    expect(others.length).toBeGreaterThan(3);
    for (const code of others) {
      expect(recruitingBoardSupportsSport(code), code).toBe(false);
    }
  });
});

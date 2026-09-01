import { describe, expect, it } from "vitest";
import {
  DEMO_ATHLETE_PASSPORT,
  DEMO_RECRUITER_TARGETS,
  ECOSYSTEM_MODULES,
  STATIC_INVESTOR_PROOF,
  SYSTEM_MODULES,
  containsBannedClaim,
} from "@/lib/athlete-houze";
import { buildStaticHealthPayload } from "@/lib/athlete-houze/health";

describe("athlete-houze static data", () => {
  it("has 14 ecosystem modules", () => {
    expect(ECOSYSTEM_MODULES).toHaveLength(14);
  });

  it("defines eleven canonical system modules", () => {
    expect(SYSTEM_MODULES).toHaveLength(11);
    expect(SYSTEM_MODULES.map((m) => m.name)).toEqual([
      "Athlete Graph",
      "Momentum Scores",
      "Autopilot Plan",
      "Athlete Passport",
      "Recruiting Board",
      "Recruiting FitMap",
      "Football Opportunity Graph",
      "Recruiter Contact Engine",
      "Coach Outreach Drafts",
      "Ecosystem Demo",
      "Investor Presentation",
    ]);
  });

  it("uses fictional demo athlete only", () => {
    expect(DEMO_ATHLETE_PASSPORT.displayName).toBe("Jaylen Carter");
    expect(DEMO_ATHLETE_PASSPORT.slug).toContain("jaylen-carter");
  });

  it("recruiter targets use fictional institutions with safety fields", () => {
    for (const target of DEMO_RECRUITER_TARGETS) {
      expect(target.institutionName).toMatch(/University|College|Institute/);
      expect(target.publicContactTypes.length).toBeGreaterThan(0);
      expect(target.sourceUrl).toBeTruthy();
      expect(target.consentStatus).toBeTruthy();
    }
  });

  it("investor proof does not invent traction numbers", () => {
    const joined = JSON.stringify(STATIC_INVESTOR_PROOF);
    expect(joined).not.toMatch(/\$[0-9,]+/);
    expect(joined).not.toMatch(/[0-9]{2,}\s+(signups|users|customers)/i);
    expect(STATIC_INVESTOR_PROOF.notYetProven.length).toBeGreaterThan(0);
  });

  it("public strings avoid banned phrases", () => {
    const corpus = [
      DEMO_ATHLETE_PASSPORT.parentSafeSummary,
      DEMO_ATHLETE_PASSPORT.recruitingReadiness,
      STATIC_INVESTOR_PROOF.solution,
    ].join(" ");
    expect(containsBannedClaim(corpus)).toBe(false);
  });

  it("health payload is safe without database", () => {
    const payload = buildStaticHealthPayload();
    expect(payload.ok).toBe(true);
    expect(payload.appName).toBe("Athlete Houze");
    expect(payload.routeCount).toBeGreaterThan(0);
    expect(JSON.stringify(payload)).not.toMatch(/postgresql:\/\//i);
  });
});

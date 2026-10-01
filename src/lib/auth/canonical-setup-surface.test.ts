import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { OBSOLETE_INTAKE_PATHS } from "./canonical-setup-schema";

function readRepo(relativePath: string) {
  return readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

describe("canonical setup surface contracts", () => {
  it("setup page uses CanonicalSetupForm; READY athletes continue to the requested module", () => {
    const setup = readRepo("src/app/dashboard/setup/page.tsx");
    expect(setup).toContain("CanonicalSetupForm");
    expect(setup).not.toContain("ParticipantSetupPanel");
    expect(setup).toContain('status === "READY"');
    expect(setup).toContain("continuePath");
    expect(setup).toContain("Welcome to Athlete Houze");
  });

  it("does not embed the access-gating form on Dashboard, FitMap, Autopilot, Athlete Graph, or Intelligence", () => {
    const surfaces = [
      "src/app/dashboard/page.tsx",
      "src/app/dashboard/recruiting-fitmap/page.tsx",
      "src/app/dashboard/intelligence/page.tsx",
      "src/app/dashboard/athlete-graph/page.tsx",
      "src/app/dashboard/autopilot/page.tsx",
      "src/app/dashboard/profile/page.tsx",
      "src/app/dashboard/journey/page.tsx",
    ];
    for (const file of surfaces) {
      const source = readRepo(file);
      expect(source).not.toContain("CanonicalSetupForm");
      expect(source).not.toContain("ParticipantSetupPanel");
    }
  });

  it("canonical form omits recruiting extras, GPA, film, phone, and address", () => {
    const form = readRepo("src/components/auth/CanonicalSetupForm.tsx");
    const schema = readRepo("src/lib/auth/canonical-setup-schema.ts");
    expect(schema).toContain("I am the athlete");
    expect(schema).toContain("I am the parent or guardian");
    expect(form).toContain("RELATIONSHIP_INTENT_OPTIONS");
    expect(form).toContain("Sport-specific position");
    expect(form).toContain("Create Athlete Profile");
    expect(form).not.toMatch(/\bGPA\b/);
    expect(form).not.toMatch(/\bfilm\b/i);
    expect(form).not.toMatch(/\bphone\b/i);
    expect(form).not.toMatch(/\baddress\b/i);
    expect(form).not.toContain("academicGpa");
    expect(form).not.toContain("Athlete display name");
  });

  it("server action imports the shared schema instead of a local duplicate", () => {
    const action = readRepo("src/app/actions/setup-athlete-actions.ts");
    expect(action).toContain("validateCanonicalSetupPayload");
    expect(action).toContain("@/lib/auth/canonical-setup-schema");
    expect(action).not.toContain("z.literal(\"athlete_self\")");
    expect(action).toContain("persistAthleteSetupAction");
  });

  it("next.config redirects obsolete intake URLs to canonical Setup", () => {
    const config = readRepo("next.config.ts");
    for (const obsolete of OBSOLETE_INTAKE_PATHS) {
      expect(config).toContain(`source: "${obsolete}"`);
    }
    expect(config).toContain('destination: "/dashboard/setup"');
  });

  it("protected-route guards send stale policy users to Setup without recreating the athlete", () => {
    const guards = readRepo("src/lib/auth/page-guards.ts");
    const gateway = readRepo("src/lib/auth/active-athlete-context.ts");
    expect(guards).toContain("POLICY_UPDATE");
    expect(gateway).toContain("acknowledgementsMatchCurrentPolicies");
  });
});

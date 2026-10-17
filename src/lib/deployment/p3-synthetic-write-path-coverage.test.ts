/**
 * Documents authenticated private-write entrypoints guarded via
 * getOrCreateAuthenticatedUser → assertP3SyntheticWriteSubjectAllowed.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

function read(rel: string): string {
  return readFileSync(path.join(ROOT, rel), "utf8");
}

describe("P3 synthetic write path coverage (static)", () => {
  it("centralizes provisioning guard in internal-user", () => {
    expect(read("src/lib/auth/internal-user.ts")).toContain(
      "assertP3SyntheticWriteSubjectAllowed",
    );
  });

  it("covers canonical setup and save-board claim actions", () => {
    expect(read("src/app/actions/setup-athlete-actions.ts")).toContain(
      "isP3SyntheticWriteAccessDeniedError",
    );
    expect(read("src/lib/auth/claim-and-save-board.ts")).toContain(
      "isP3SyntheticWriteAccessDeniedError",
    );
    expect(read("src/app/api/ownership/claim-save/route.ts")).toContain("accessDenied");
  });

  it("routes identity, graph, autopilot, and support-team writes through internal user", () => {
    for (const file of [
      "src/app/actions/update-canonical-identity.ts",
      "src/app/actions/save-graph-measurement.ts",
      "src/lib/autopilot/authorize-autopilot-entity.ts",
      "src/app/actions/support-team-actions.ts",
      "src/app/actions/select-active-athlete.ts",
    ]) {
      const source = read(file);
      expect(source, file).toMatch(
        /requirePageAthleteAccess|requireCurrentInternalUser|requireAthleteWriteAccess|getOrCreateAuthenticatedUser/,
      );
    }
  });

  it("excludes unauthenticated privacy filesystem writes from the Clerk subject gate", () => {
    const privacy = read("src/app/actions/privacy-actions.ts");
    expect(privacy).toContain("recordPrivacyConsentAction");
    expect(privacy).not.toContain("getOrCreateAuthenticatedUser");
  });

  it("covers college-universe authenticated writes via requireAuthenticatedIdentity", () => {
    expect(read("src/lib/auth/identity.ts")).toContain("assertP3SyntheticWriteSubjectAllowed");
    expect(read("src/app/api/college-universe/research-saves/route.ts")).toContain(
      "requireAuthenticatedIdentity",
    );
  });
});

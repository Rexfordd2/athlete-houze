import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  canonicalIdentityUpdateSchema,
  validateCanonicalIdentityUpdate,
} from "./canonical-setup-schema";

function read(relative: string): string {
  return readFileSync(path.join(process.cwd(), relative), "utf8");
}

const validPayload = {
  athleteId: "11111111-1111-4111-8111-111111111111",
  displayName: "  Jordan Reed  ",
  classification: "high_school",
  primarySport: "football",
  position: "qb",
  gradYear: "2028",
  state: "tx",
  guardianAcknowledged: true,
};

/**
 * R6: the Athlete Graph told athletes to "change them in Settings", but
 * Settings holds only Clerk account controls and Setup redirects an athlete
 * whose profile is already complete. These cover the edit path that replaced
 * that dead end.
 */
describe("canonical identity update payload", () => {
  it("accepts and normalizes the canonical Setup fields", () => {
    const parsed = validateCanonicalIdentityUpdate(validPayload);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.displayName).toBe("Jordan Reed");
    expect(parsed.data.gradYear).toBe(2028);
    // The schema uppercases state; position casing is normalized on write.
    expect(parsed.data.state).toBe("TX");
  });

  it("requires a name", () => {
    const parsed = validateCanonicalIdentityUpdate({
      ...validPayload,
      displayName: "   ",
    });
    expect(parsed.success).toBe(false);
  });

  it("requires the athlete the form was opened for", () => {
    expect(
      validateCanonicalIdentityUpdate({ ...validPayload, athleteId: "nope" })
        .success,
    ).toBe(false);
    const withoutAthlete: Record<string, unknown> = { ...validPayload };
    delete withoutAthlete.athleteId;
    expect(validateCanonicalIdentityUpdate(withoutAthlete).success).toBe(false);
  });

  it("rejects an out-of-range class year", () => {
    expect(
      validateCanonicalIdentityUpdate({ ...validPayload, gradYear: "1899" })
        .success,
    ).toBe(false);
  });

  it("cannot change the relationship", () => {
    // Editing a name must not be a route to becoming athlete_self.
    expect(canonicalIdentityUpdateSchema.shape).not.toHaveProperty(
      "relationshipIntent",
    );
    const parsed = validateCanonicalIdentityUpdate({
      ...validPayload,
      relationshipIntent: "athlete_self",
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data).not.toHaveProperty("relationshipIntent");
  });
});

describe("canonical identity update action boundaries", () => {
  const action = read("src/app/actions/update-canonical-identity.ts");

  it("resolves the athlete from the session and requires write scope", () => {
    expect(action).toMatch(/requirePageAthleteAccess/);
    expect(action).toMatch(/canWriteAthleteResource\(\s*access\.relationship,\s*"progressive_profile"/);
  });

  it("refuses a write when the active athlete changed under the form", () => {
    expect(action).toMatch(/input\.athleteId !== access\.athleteId/);
    expect(action).toMatch(/Nothing was saved/);
  });

  it("reuses the canonical schema, patch, and store instead of a second path", () => {
    expect(action).toMatch(/validateCanonicalIdentityUpdate/);
    expect(action).toMatch(/canonicalAthleteIdentityPatch/);
    expect(action).toMatch(/getOwnershipStore\(\)\.updateAthlete/);
  });

  it("keeps the minor/guardian safeguard and reads the role from the link", () => {
    expect(action).toMatch(/evaluateCanonicalSetupSafeguards/);
    expect(action).toMatch(/access\.relationship\.relationshipType === "guardian"/);
  });
});

describe("Athlete Graph identity editing surface", () => {
  it("edits identity in place rather than pointing at account settings", () => {
    const workspace = read("src/components/dashboard/AthleteGraphWorkspace.tsx");
    expect(workspace).toMatch(/GraphIdentityForm/);
    expect(workspace).not.toMatch(/Change them in Settings/);
    expect(workspace).not.toMatch(/href="\/dashboard\/settings"/);
  });

  it("passes the authorized athlete id from the page guard", () => {
    const page = read("src/app/dashboard/athlete-graph/page.tsx");
    expect(page).toMatch(/athleteId=\{access\.athleteId\}/);
  });

  it("keeps the form out of the access-gating setup flow", () => {
    const form = read("src/components/dashboard/GraphIdentityForm.tsx");
    expect(form).not.toMatch(/CanonicalSetupForm/);
    expect(form).not.toMatch(/legalAcknowledged/);
    expect(form).toMatch(/validateCanonicalIdentityUpdate/);
  });

  it("keeps a saved non-football sport instead of relabeling it", () => {
    const form = read("src/components/dashboard/GraphIdentityForm.tsx");
    expect(form).toMatch(/isCustomerSportCode\(value\)/);
    expect(form).not.toMatch(/primarySport === "football" \? position/);
    const workspace = read("src/components/dashboard/AthleteGraphWorkspace.tsx");
    expect(workspace).toMatch(/sportDisplayName/);
    expect(workspace).not.toMatch(/Skill & football IQ/);
  });
});

describe("graph self-reported field definitions are not server actions", () => {
  it("lives in a shared module, not the use-server file", () => {
    const definitions = read("src/lib/athlete-graph/self-reported-fields.ts");
    expect(definitions).toContain("GRAPH_SELF_REPORTED_FIELDS");
    expect(definitions.split("\n")[0]!.trim()).not.toBe('"use server";');

    const action = read("src/app/actions/save-graph-measurement.ts");
    expect(action.split("\n")[0]!.trim()).toBe('"use server";');
    expect(action).not.toMatch(/export const GRAPH_SELF_REPORTED_FIELDS/);
    expect(action).not.toMatch(/^export type /m);
  });

  it("is read from the shared module by the client form", () => {
    const form = read("src/components/dashboard/GraphMeasurementForm.tsx");
    expect(form).toMatch(/@\/lib\/athlete-graph\/self-reported-fields/);
    expect(form).not.toMatch(
      /GRAPH_SELF_REPORTED_FIELDS[\s\S]*?from "@\/app\/actions\/save-graph-measurement"/,
    );
  });
});

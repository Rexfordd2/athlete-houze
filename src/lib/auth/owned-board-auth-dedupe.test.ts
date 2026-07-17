import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("owned board auth dedupe", () => {
  it("page session access reuses user and relationship for permission checks", () => {
    const pageGuards = readFileSync(
      path.join(process.cwd(), "src/lib/auth/page-guards.ts"),
      "utf8",
    );
    expect(pageGuards).toContain("resolveOwnedAthleteAccessForSession");
    expect(pageGuards).toContain("relationship: resolved.relationship");
    expect(pageGuards).toContain("user,");
  });

  it("API owned session access does not re-query the relationship", () => {
    const claims = readFileSync(
      path.join(process.cwd(), "src/lib/auth/anonymous-claims.ts"),
      "utf8",
    );
    expect(claims).toContain("resolveOwnedAthleteAccessForSession");
    const requireOwned = claims.slice(
      claims.indexOf("export async function requireOwnedSessionAccess"),
    );
    const body = requireOwned.slice(
      0,
      requireOwned.indexOf("export async function") > 0
        ? requireOwned.indexOf("\nexport ")
        : requireOwned.length,
    );
    // One relationship resolution via resolveOwnedAthleteAccessForSession; no second findActiveRelationship.
    expect(body.match(/findActiveRelationship/g) ?? []).toHaveLength(0);
    expect(body).toContain("resolveOwnedAthleteAccessForSession");
  });

  it("relationship access accepts reused user and relationship", () => {
    const authz = readFileSync(
      path.join(process.cwd(), "src/lib/auth/athlete-authorization.ts"),
      "utf8",
    );
    expect(authz).toContain("RelationshipAccessReuse");
    expect(authz).toContain("opts.reuse?.user");
    expect(authz).toContain("opts.reuse?.relationship");
  });
});

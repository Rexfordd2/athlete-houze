import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { passportSlugForAthlete } from "./passport-slug";

function read(relativePath: string): string {
  return readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

describe("passport server actions", () => {
  const source = read("src/app/actions/passport-actions.ts");

  it("drops demo gates and athlete-id allowlists from every action", () => {
    expect(source).not.toContain("assertDemoMutationAllowed");
    expect(source).not.toContain("assertAthleteIdAllowed");
    expect(source).not.toContain("DEMO_ATHLETE_ID");
  });

  it("requires no default athlete id", () => {
    expect(source).toContain("export async function generatePassportDraftAction(");
    expect(source).toMatch(/generatePassportDraftAction\([\s\S]*?athleteId:\s*string/);
    expect(source).not.toMatch(/athleteId\s*=\s*DEMO_ATHLETE_ID/);
    expect(source).toContain("requirePassportWriteAccess(athleteId)");
  });

  it("authorizes every mutation against the caller's relationship", () => {
    for (const call of [
      "requirePassportWriteAccess(athleteId)",
      "authorizePassportWrite(passportId)",
      "authorizePassportReview(passportId)",
      "authorizeShareLinkWrite(shareLinkId)",
    ]) {
      expect(source).toContain(call);
    }
  });

  it("routes approve and reject through reviewer authority only", () => {
    const approve = source.slice(
      source.indexOf("export async function approvePassportAction"),
      source.indexOf("export async function rejectPassportAction"),
    );
    expect(approve).toContain("authorizePassportReview");
    expect(approve).not.toContain("authorizePassportWrite");

    const reject = source.slice(
      source.indexOf("export async function rejectPassportAction"),
      source.indexOf("export async function publishPassportAction"),
    );
    expect(reject).toContain("authorizePassportReview");
    expect(reject).toContain("A rejection reason is required");
  });

  it("re-resolves a submitted passport id against the authorized athlete", () => {
    expect(source).toContain("requirePassportForAthlete(passportId, athleteId)");
  });
});

describe("passport authorization module", () => {
  const source = read("src/lib/passport/authorize-passport-entity.ts");

  it("is server-only and never trusts a client id as ownership", () => {
    expect(source).toContain('import "server-only"');
    expect(source).toContain("requireEntityId");
    expect(source).toContain("isOwnedAthleteUuid");
  });

  it("uses passport_config for writes and forbids athlete self-review", () => {
    expect(source).toContain('PASSPORT_WRITE_RESOURCE = "passport_config"');
    expect(source).toContain('PASSPORT_REVIEW_RESOURCE = "share_safe_passport"');
    const reviewer = source.slice(
      source.indexOf("export async function requirePassportReviewerAccess"),
    );
    expect(reviewer).toContain('relationshipType === "athlete_self"');
    expect(reviewer).toContain("throw new OwnershipAuthorizationError()");
  });

  it("hides existence when a row is missing", () => {
    expect(source).not.toContain("Passport not found");
    expect(source).not.toContain("Share link not found");
  });
});

describe("passport API ownership", () => {
  it("publish resolves the passport's athlete before writing", () => {
    const route = read("src/app/api/passport/publish/route.ts");
    expect(route).toContain("authorizePassportWrite(body.passportId)");
    expect(route).toContain("ownershipErrorResponse");
    expect(route).not.toContain("assertDemoMutationAllowed");
    // The previous version selected the passport and published with no check.
    expect(route).not.toMatch(/\bdb\s*\n?\s*\.select\(/);
  });

  it("share-link uses the caller relationship instead of an allowlist", () => {
    const route = read("src/app/api/passport/share-link/route.ts");
    expect(route).toContain("authorizePassportWrite(body.passportId)");
    expect(route).toContain("ownershipErrorResponse");
    expect(route).not.toContain("assertAthleteIdAllowed");
    expect(route).not.toContain("assertDemoMutationAllowed");
    // Rate limiting stays ahead of the authorization work.
    expect(route.indexOf("checkRateLimit(")).toBeLessThan(
      route.indexOf("authorizePassportWrite(body.passportId)"),
    );
  });

  it("proof-cards validates a submitted passport id", () => {
    const route = read("src/app/api/passport/proof-cards/route.ts");
    expect(route).toContain("requirePassportForAthlete(passportId, athleteId)");
    expect(route).toContain("passportActorFromAccess(access, athleteId)");
    expect(route).not.toContain("assertDemoMutationAllowed");
  });
});

describe("passport workspace surface", () => {
  it("mounts the real passport components behind capability props", () => {
    const workspace = read("src/components/passport/PassportWorkspace.tsx");
    for (const component of [
      "PassportPreview",
      "PassportReadinessScore",
      "MomentumProofCards",
      "PassportReviewControls",
      "PassportShareLinksPanel",
      "AssessmentReportPanel",
    ]) {
      expect(workspace).toContain(component);
    }
    expect(workspace).toContain("canManage");
    expect(workspace).toContain("canReview");
    // Preview / Edit / Sharing come from one tab registry.
    expect(workspace).toContain("PASSPORT_TABS");
  });

  it("offers a real create-draft action when no passport exists", () => {
    const workspace = read("src/components/passport/PassportWorkspace.tsx");
    expect(workspace).toContain('activeTab === "preview" && !passport');
    expect(workspace).toContain("Create your passport draft");
    expect(workspace).toContain("PassportBuilderPanel");
  });

  it("keeps review controls out of an unauthorized viewer's reach", () => {
    const actions = read("src/components/passport/PassportSharingActions.tsx");
    expect(actions).toContain("canReview ? (");
    expect(actions).toContain("canManage ? (");
    expect(actions).toContain("shareScopeStale");
    expect(actions).toContain("shareReviewRequired");
    expect(actions).toContain("Review required before sharing");
    expect(read("src/app/passport/share/[token]/page.tsx")).toContain(
      "PublicPassportShareDocument",
    );
    expect(read("src/components/passport/PublicPassportShareDocument.tsx")).toContain(
      "Share-authorized Graph observations",
    );
    // A rejection cannot be submitted without a reason.
    expect(actions).toContain("!reason.trim()");
  });

  it("shows no live badge over the demo experience", () => {
    const page = read("src/app/dashboard/passport/page.tsx");
    expect(page).not.toContain("PassportValueExperience");
  });
});

describe("passport slug", () => {
  it("derives a per-athlete slug instead of one shared demo slug", () => {
    const generate = read("src/lib/passport/generate-athlete-passport.ts");
    expect(generate).not.toContain("DEMO_ATHLETE_SLUG");
    expect(generate).toContain("forceRegenerate");
    expect(generate).toContain('approvalStatus: humanReviewRequired ? ("needs_review" as const)');
    expect(generate).not.toContain('approvalStatus: "approved"');
  });

  it("produces distinct slugs for distinct athletes with the same name", () => {
    const a = passportSlugForAthlete(
      "Jaylen Carter",
      "11111111-1111-4111-8111-111111111111",
    );
    const b = passportSlugForAthlete(
      "Jaylen Carter",
      "22222222-2222-4222-8222-222222222222",
    );
    expect(a).not.toEqual(b);
    expect(a).toMatch(/^jaylen-carter-[0-9a-f]{8}$/);
  });

  it("still returns a usable slug for a name with no latin characters", () => {
    expect(
      passportSlugForAthlete("///", "33333333-3333-4333-8333-333333333333"),
    ).toBe("athlete-33333333");
  });
});

describe("share link provenance", () => {
  it("records the real creator and revoker instead of a demo operator", () => {
    const create = read("src/lib/passport/create-passport-share-link.ts");
    expect(create).toContain("input.actor?.label");
    const revoke = read("src/lib/passport/revoke-passport-share-link.ts");
    expect(revoke).toContain("revokedByLabel");
  });
});

import { describe, expect, it } from "vitest";
import { BANNED_CLAIMS } from "@/lib/athlete-houze/safety";
import {
  INVESTOR_EVIDENCE_CLAIMS,
  INVESTOR_PROOF_TYPES,
  NOT_YET_PROVEN_VALUE,
  REQUIRED_NON_PUBLIC_CLAIM_IDS,
  SEED_ASK_CLAIM_ID,
  assertPublicClaimsPermitted,
  getNonPublicInvestorClaims,
  getPublicInvestorClaims,
  validateInvestorEvidenceRegistry,
} from "./investor-proof";

describe("investor evidence registry", () => {
  it("has unique ids and complete required fields", () => {
    expect(validateInvestorEvidenceRegistry()).toEqual([]);
    const ids = INVESTOR_EVIDENCE_CLAIMS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("only uses allowed proof types", () => {
    for (const claim of INVESTOR_EVIDENCE_CLAIMS) {
      expect(INVESTOR_PROOF_TYPES).toContain(claim.proofType);
    }
  });

  it("requires public claims to be sourced, dated, and permitted", () => {
    const violations = assertPublicClaimsPermitted(BANNED_CLAIMS);
    expect(violations).toEqual([]);

    const publicClaims = getPublicInvestorClaims();
    expect(publicClaims.length).toBeGreaterThan(10);
    for (const claim of publicClaims) {
      expect(claim.publicDisplayPermission).toBe(true);
      expect(claim.source.trim().length).toBeGreaterThan(0);
      expect(claim.verifiedDate.trim().length).toBeGreaterThan(0);
    }
  });

  it("keeps operator contact counts and demo-seed dollars non-public", () => {
    for (const id of REQUIRED_NON_PUBLIC_CLAIM_IDS) {
      const claim = INVESTOR_EVIDENCE_CLAIMS.find((c) => c.id === id);
      expect(claim, id).toBeDefined();
      expect(claim!.publicDisplayPermission).toBe(false);
    }

    const nonPublic = getNonPublicInvestorClaims();
    expect(nonPublic.some((c) => c.id === "inv-operator-contact-lake-count")).toBe(
      true,
    );
    expect(nonPublic.some((c) => /680/.test(c.value))).toBe(true);
    expect(
      getPublicInvestorClaims().some((c) => /\b680\b/.test(c.value)),
    ).toBe(false);
  });

  it("labels traction metrics as Not yet proven when public", () => {
    const tractionIds = [
      "inv-nyp-waitlist",
      "inv-nyp-partner-revenue",
      "inv-nyp-founding-packages",
      "inv-nyp-cohort-retention",
      "inv-nyp-lois",
      "inv-deck-nyp-repeatable-revenue",
    ];
    for (const id of tractionIds) {
      const claim = INVESTOR_EVIDENCE_CLAIMS.find((c) => c.id === id);
      expect(claim?.value).toBe(NOT_YET_PROVEN_VALUE);
      expect(claim?.publicDisplayPermission).toBe(true);
      expect(claim?.proofType).toBe("still_validating");
    }
  });

  it("classifies seed ask as fundraising ask, not traction", () => {
    const ask = INVESTOR_EVIDENCE_CLAIMS.find((c) => c.id === SEED_ASK_CLAIM_ID);
    expect(ask).toBeDefined();
    expect(ask!.value).toBe("~$300K");
    expect(ask!.proofType).toBe("still_validating");
    expect(ask!.notes.toLowerCase()).toContain("not revenue");
    expect(ask!.publicDisplayPermission).toBe(true);
  });

  it("does not mark custom domain or production dashboard as live_product", () => {
    const domain = INVESTOR_EVIDENCE_CLAIMS.find(
      (c) => c.id === "inv-prod-custom-domain",
    );
    const dashboard = INVESTOR_EVIDENCE_CLAIMS.find(
      (c) => c.id === "inv-prod-dashboard",
    );
    expect(domain?.value).toBe(NOT_YET_PROVEN_VALUE);
    expect(domain?.proofType).not.toBe("live_product");
    expect(dashboard?.value).toBe(NOT_YET_PROVEN_VALUE);
    expect(dashboard?.proofType).not.toBe("live_product");
  });

  it("does not describe ecosystem demo or fictional passport as live_product", () => {
    const ecosystem = INVESTOR_EVIDENCE_CLAIMS.find(
      (c) => c.id === "inv-module-ecosystem-demo",
    );
    const mocks = INVESTOR_EVIDENCE_CLAIMS.find(
      (c) => c.id === "inv-current-proof-fictional-mocks",
    );
    expect(ecosystem?.proofType).toBe("still_validating");
    expect(mocks?.proofType).toBe("still_validating");
  });
});

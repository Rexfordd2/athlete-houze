import { describe, expect, it } from "vitest";
import { mergeCanonicalProgramFields, preferredSourceIdentity } from "./source-precedence";

describe("source precedence", () => {
  it("keeps NCAA identity over later EADA identity", () => {
    expect(
      preferredSourceIdentity(
        { provider: "ncaa", key: "football:Ferris" },
        { provider: "eada", key: "eada:169910:football" },
      ),
    ).toEqual({ provider: "ncaa", key: "football:Ferris" });
  });

  it("does not treat EADA as NCAA division authority", () => {
    const merged = mergeCanonicalProgramFields({
      existing: {
        governingBody: "ncaa",
        division: "I",
        subdivision: "FBS",
        conference: "CUSA",
        programStatus: "active",
        verificationStatus: "verified",
        lastVerifiedAt: "2025-09-25",
        preferredSourceProvider: "ncaa",
      },
      incoming: {
        provider: "eada",
        governingBody: "unknown",
        division: null,
        subdivision: null,
        conference: null,
        programStatus: "active",
        verificationStatus: "source_reported",
        lastVerifiedAt: "2026-01-01",
      },
    });
    expect(merged.governingBody).toBe("ncaa");
    expect(merged.division).toBe("I");
    expect(merged.subdivision).toBe("FBS");
  });

  it("preserves official returning status against older annual data", () => {
    const merged = mergeCanonicalProgramFields({
      existing: {
        governingBody: "ncaa",
        division: "III",
        subdivision: null,
        conference: null,
        programStatus: "returning",
        verificationStatus: "verified",
        lastVerifiedAt: "2025-03-17",
        preferredSourceProvider: "reviewed_official_sample",
      },
      incoming: {
        provider: "ncaa",
        governingBody: "ncaa",
        division: "III",
        subdivision: null,
        conference: null,
        programStatus: "inactive",
        verificationStatus: "verified",
        lastVerifiedAt: "2025-09-25",
      },
    });
    expect(merged.programStatus).toBe("returning");
  });
});

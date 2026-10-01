import { describe, expect, it } from "vitest";
import { isBoundRevocationAcknowledgement } from "./pairing";
const expected = { houzeAthleteId: "11111111-1111-4111-8111-111111111111", externalAthleteId: "22222222-2222-4222-8222-222222222222", revocationId: "33333333-3333-4333-8333-333333333333" };
describe("bound reciprocal revocation acknowledgement", () => {
  it("accepts only the exact confirmed operation", () => {
    expect(isBoundRevocationAcknowledgement({ status: "revoked", ...expected }, expected)).toBe(true);
  });
  for (const key of ["houzeAthleteId", "externalAthleteId", "revocationId", "status"]) {
    it(`rejects mismatched ${key}`, () => {
      expect(isBoundRevocationAcknowledgement({ status: "revoked", ...expected, [key]: "different" }, expected)).toBe(false);
    });
  }
  it("rejects missing operation ids, unknown fields and old two-id acknowledgements", () => {
    expect(isBoundRevocationAcknowledgement({ status: "revoked", houzeAthleteId: expected.houzeAthleteId, externalAthleteId: expected.externalAthleteId }, expected)).toBe(false);
    expect(isBoundRevocationAcknowledgement({ status: "revoked", ...expected, privateNotes: "unexpected" }, expected)).toBe(false);
    expect(isBoundRevocationAcknowledgement(null, expected)).toBe(false);
  });
});

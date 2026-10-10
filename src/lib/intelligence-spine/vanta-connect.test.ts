import { describe, expect, it } from "vitest";
import {
  VANTA_PAIRING_CODE_RE,
  VANTA_SOURCE_APP,
} from "./vanta-connect";

describe("Vanta pairing contract helpers", () => {
  it("accepts AHVT pairing codes and rejects NIL AHNR codes", () => {
    expect(VANTA_PAIRING_CODE_RE.test("AHVT-ABCD-2345")).toBe(true);
    expect(VANTA_PAIRING_CODE_RE.test("AHNR-ABCD-2345")).toBe(false);
    expect(VANTA_PAIRING_CODE_RE.test("AHVT-INVALID")).toBe(false);
  });

  it("keeps the Vanta source app distinct from NIL Roster", () => {
    expect(VANTA_SOURCE_APP).toBe("vanta");
    expect(VANTA_SOURCE_APP).not.toBe("nil_roster");
  });
});

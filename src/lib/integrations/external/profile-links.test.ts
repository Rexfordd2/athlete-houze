import { describe, expect, it } from "vitest";
import { normalizeProfileReference } from "./profile-links";

describe("normalizeProfileReference", () => {
  it("normalizes a Hudl link to one spelling", () => {
    const a = normalizeProfileReference("hudl", "hudl.com/profile/12345/jane-doe/?utm=x#top");
    const b = normalizeProfileReference("hudl", "https://www.hudl.com/profile/12345/jane-doe");
    expect(a).toEqual(b);
    expect(a.ok && a.value).toBe("https://www.hudl.com/profile/12345/jane-doe");
  });

  it("rejects other hosts, credentials, ports and the home page", () => {
    expect(normalizeProfileReference("hudl", "https://evil.example/profile/1").ok).toBe(false);
    expect(normalizeProfileReference("hudl", "https://user:pw@www.hudl.com/profile/1").ok).toBe(false);
    expect(normalizeProfileReference("hudl", "https://www.hudl.com:8443/profile/1").ok).toBe(false);
    expect(normalizeProfileReference("hudl", "https://www.hudl.com/").ok).toBe(false);
    expect(normalizeProfileReference("hudl", "javascript:alert(1)").ok).toBe(false);
  });

  it("accepts an NCAA ID as digits only", () => {
    const ref = normalizeProfileReference("ncaa_eligibility", "2109-876-543");
    expect(ref).toMatchObject({ ok: true, kind: "self_reported_id", value: "2109876543" });
    expect(normalizeProfileReference("ncaa_eligibility", "abc").ok).toBe(false);
  });

  it("refuses apps that take no link", () => {
    expect(normalizeProfileReference("whoop", "https://whoop.com/x").ok).toBe(false);
  });
});

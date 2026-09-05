import { describe, expect, it } from "vitest";
import {
  CANONICAL_PRIVACY_POLICY_BODY,
  CANONICAL_PRIVACY_POLICY_SHA256,
  CANONICAL_TERMS_OF_USE_BODY,
  CANONICAL_TERMS_OF_USE_SHA256,
} from "@/legal/canonical-bodies.generated";
import { hashPolicyBody } from "./hash-policy-body";
import { TEST_POLICY_CONTENT_HASH } from "./policy-configuration";

describe("hashPolicyBody", () => {
  it("hashes canonical privacy and terms UTF-8 bodies to the founder-approved values", () => {
    expect(hashPolicyBody(CANONICAL_PRIVACY_POLICY_BODY)).toBe(
      CANONICAL_PRIVACY_POLICY_SHA256,
    );
    expect(hashPolicyBody(CANONICAL_TERMS_OF_USE_BODY)).toBe(
      CANONICAL_TERMS_OF_USE_SHA256,
    );
    expect(CANONICAL_PRIVACY_POLICY_SHA256).toBe(
      "28990c8848f89a6778ad284018ca7b60dba667107ed6e4ac53d22298df418598",
    );
    expect(CANONICAL_TERMS_OF_USE_SHA256).toBe(
      "d1bfa4c6ee2847820f379df7ef009a22de3e0bb2ccd5bd3d80a25aa53acc2ae2",
    );
  });

  it("does not treat the empty-string test fixture as a production body hash", () => {
    expect(hashPolicyBody(CANONICAL_PRIVACY_POLICY_BODY)).not.toBe(
      TEST_POLICY_CONTENT_HASH,
    );
    expect(hashPolicyBody("")).toBe(TEST_POLICY_CONTENT_HASH);
  });
});

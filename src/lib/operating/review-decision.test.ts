import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  operatingReviewApprovalCanonical,
  operatingReviewApprovalHash,
  sanitizeOperatingRejectionReason,
} from "./review-decision";

describe("operating review decisions", () => {
  it("binds the authorized plan hash and proposal version", () => {
    const canonical = operatingReviewApprovalCanonical({
      proposalVersion: 1,
      planHash: "abc",
    });
    expect(canonical).toBe('{"planHash":"abc","proposalVersion":1}');
    const hash = operatingReviewApprovalHash({ planHash: "abc", proposalVersion: 1 });
    expect(hash).toHaveLength(64);
    expect(operatingReviewApprovalHash({ planHash: "abc", proposalVersion: 1 })).toBe(hash);
    expect(operatingReviewApprovalHash({ planHash: "abd", proposalVersion: 1 })).not.toBe(hash);
    expect(operatingReviewApprovalHash({ planHash: "abc", proposalVersion: 2 })).not.toBe(hash);
  });

  it("redacts rejection reasons before they can be stored", () => {
    const sanitized = sanitizeOperatingRejectionReason(
      " Stop Bearer super-secret-token sk-test-abcdefghij api_key=pk_live_abcdef1234 ",
    );
    expect(sanitized.startsWith("Stop ")).toBe(true);
    expect(sanitized).not.toContain("Bearer super-secret-token");
    expect(sanitized).not.toContain("sk-test-abcdefghij");
    expect(sanitized).not.toContain("pk_live_abcdef1234");
    expect(sanitized).toContain("[redacted]");
  });

  it("records the future operator gate without checking it in persistence", () => {
    const raw = readFileSync(new URL("./review-decision.ts", import.meta.url), "utf8");
    expect(raw).toContain("requireAuthenticatedOperator()");
    expect(raw).toContain("Do not accept reviewerUserId from an untrusted client.");
    const source = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(source).not.toContain("requireAuthenticatedOperator");
    expect(source).not.toMatch(/\.transaction\s*\(/);
    expect(source).not.toMatch(/openai|AIProvider|fetch\s*\(/i);
    expect(source).toContain("owner_access AS MATERIALIZED");
    expect(source).toContain("active_consent AS MATERIALIZED");
    expect(source).toContain("reviewer_access AS MATERIALIZED");
    expect(source).toContain("relationship_type = 'authorized_operator'");
    expect(source).toContain("FOR UPDATE");
    expect(source).toContain("event_type = 'submitted'");
    expect(source).toContain("'human_review_approved'");
    expect(source).toContain("'review_rejected'");
    expect(source).toContain("sha256");
    expect(source).not.toContain("'running'");
    expect(source).not.toContain("'completed'");
    expect(source).not.toContain("'waiting_external'");
  });
});

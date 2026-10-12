import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { reviewEntityTypes } from "@/db/schema/review-events";
import { effectiveAuthorizationPolicy } from "./review-routing";

describe("operating review routing contract", () => {
  it("registers operating_job without renaming existing review entities", () => {
    expect(reviewEntityTypes).toEqual([
      "autopilot_action",
      "agent_run",
      "autopilot_plan",
      "campaign_deliverable",
      "operating_job",
    ]);
  });

  it("fails closed unless both stored and current policy are internal-safe", () => {
    expect(effectiveAuthorizationPolicy("baseline_measurement", "internal_safe")).toBe(
      "internal_safe",
    );
    expect(effectiveAuthorizationPolicy("baseline_measurement", "human_review_required")).toBe(
      "human_review_required",
    );
    expect(effectiveAuthorizationPolicy("totally_unknown_future_action", "internal_safe")).toBe(
      "human_review_required",
    );
    expect(effectiveAuthorizationPolicy("outbound_communication", "internal_safe")).toBe(
      "human_review_required",
    );
    expect(effectiveAuthorizationPolicy("outbound_communication", "human_review_required")).toBe(
      "human_review_required",
    );
    expect(effectiveAuthorizationPolicy("baseline_measurement", null)).toBe("human_review_required");
  });

  it("routes in one statement and does not execute or approve", () => {
    const source = readFileSync(new URL("./review-routing.ts", import.meta.url), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    expect(source).not.toMatch(/\.transaction\s*\(/);
    expect(source).not.toMatch(/openai|AIProvider|fetch\s*\(/i);
    expect(source).toContain("authorized_actor AS MATERIALIZED");
    expect(source).toContain("active_consent AS MATERIALIZED");
    expect(source).toContain("FOR UPDATE");
    expect(source).toContain("state = 'awaiting_review'");
    expect(source).toContain("review_state = 'awaiting_review'");
    expect(source).toContain("'operating_job'");
    expect(source).toContain("'submitted'");
    expect(source).toContain("sha256");
    expect(source).toContain("IS DISTINCT FROM 'approved'");
    expect(source).toContain("operatingReviewApprovalHash");
    expect(source).toContain("stale_review");
    expect(source).not.toContain("'running'");
    expect(source).not.toContain("'completed'");
    expect(source).not.toContain("'waiting_external'");
  });
});

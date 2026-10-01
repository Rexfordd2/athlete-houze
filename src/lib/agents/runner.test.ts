import { describe, expect, it, vi } from "vitest";
import { resetAIProviderCache } from "@/lib/ai/provider";
import { AGENT_IDS } from "./types";

vi.mock("@/lib/athlete-graph/build-athlete-context", () => ({
  buildAthleteContext: vi.fn(),
}));

vi.mock("./context", () => ({
  loadAthleteGraphContext: vi.fn(),
}));

vi.mock("@/db/schema", () => ({
  agentRuns: {
    id: "id",
    athleteId: "athlete_id",
    agentId: "agent_id",
    inputJson: "input_json",
    outputJson: "output_json",
    confidenceScore: "confidence_score",
    requiresHumanReview: "requires_human_review",
    humanReviewRequired: "human_review_required",
    reviewReason: "review_reason",
    approvalStatus: "approval_status",
    providerName: "provider_name",
    modelName: "model_name",
    inputContextSummary: "input_context_summary",
    status: "status",
    errorMessage: "error_message",
    createdAt: "created_at",
  },
}));

describe("runAgent integration", () => {
  it("agent registry contains all 13 required agents", async () => {
    const { agentRegistry } = await import("./registry");
    expect(Object.keys(agentRegistry)).toHaveLength(13);
    for (const id of AGENT_IDS) {
      expect(agentRegistry[id]).toBeDefined();
    }
  });

  it("uses mock provider path when configured", async () => {
    vi.stubEnv("AI_PROVIDER", "mock");
    resetAIProviderCache();
    const { getAIProvider } = await import("@/lib/ai/provider");
    expect(getAIProvider().providerName).toBe("mock");
  });
});

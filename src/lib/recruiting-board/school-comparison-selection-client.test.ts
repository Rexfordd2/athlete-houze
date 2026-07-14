import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getValidatedComparisonSelection,
  readComparisonSelectionIds,
  setComparisonSelectionIds,
} from "./school-comparison-selection-client";
import type { RecruitingTarget } from "./types";

function makeTarget(id: string): RecruitingTarget {
  return {
    id,
    athleteId: "athlete-compare",
    organizationId: id,
    organizationName: `School ${id}`,
    opportunityLevel: "college_fcs",
    bestContactPathType: "staff_directory",
    bestContactUrl: "https://example.edu/football",
    verificationStatus: "verified_current",
    contactPriority: "primary",
    recheckAfter: "",
    nextAction: "",
    warnings: "",
    missingProof: "",
    targetTier: "best_25",
    targetRank: 1,
    pathwayType: "tackle",
    isFallback: false,
    whyThisTarget: "",
    expansionTier: "nearby_fit",
    fitReason: "TX",
    whyRecommended: "fit",
    riskWarning: "",
    reviewFlags: [],
  };
}

describe("school comparison selection client", () => {
  const store = new Map<string, string>();

  afterEach(() => {
    store.clear();
    vi.unstubAllGlobals();
  });

  it("persists and revalidates IDs against safe targets", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
      },
      dispatchEvent: () => true,
      addEventListener: () => {},
      removeEventListener: () => {},
    });

    const sessionId = "sess-compare-1";
    setComparisonSelectionIds(sessionId, ["a", "gone", "b"], [
      makeTarget("a"),
      makeTarget("b"),
    ]);
    expect(readComparisonSelectionIds(sessionId)).toEqual(["a", "b"]);

    const validated = getValidatedComparisonSelection(sessionId, [
      makeTarget("b"),
    ], { persistCleanup: true });
    expect(validated).toEqual(["b"]);
    expect(readComparisonSelectionIds(sessionId)).toEqual(["b"]);
  });
});

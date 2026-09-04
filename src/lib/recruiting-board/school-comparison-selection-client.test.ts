import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getComparisonSelectionServerSnapshot,
  getComparisonSelectionSnapshot,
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

  function stubWindow() {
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
  }

  it("persists and revalidates IDs against safe targets", () => {
    stubWindow();

    const sessionId = "sess-compare-1";
    setComparisonSelectionIds(sessionId, ["a", "gone", "b"], [
      makeTarget("a"),
      makeTarget("b"),
    ]);
    expect(readComparisonSelectionIds(sessionId)).toEqual(["a", "b"]);

    const validated = getValidatedComparisonSelection(
      sessionId,
      [makeTarget("b")],
      { persistCleanup: true },
    );
    expect(validated).toEqual(["b"]);
    expect(readComparisonSelectionIds(sessionId)).toEqual(["b"]);
  });

  it("accepts a deduplicated saved-program identity without a Best 25 target", () => {
    stubWindow();
    const savedCandidates = [{ id: "saved-program-public-key" }];
    setComparisonSelectionIds(
      "sess-saved-only",
      ["saved-program-public-key"],
      savedCandidates,
    );
    expect(
      getComparisonSelectionSnapshot("sess-saved-only", savedCandidates),
    ).toEqual(["saved-program-public-key"]);
  });

  it("returns a referentially stable empty snapshot for useSyncExternalStore", () => {
    stubWindow();
    const targets = [makeTarget("a"), makeTarget("b")];
    const first = getComparisonSelectionSnapshot("sess-stable-empty", targets);
    const second = getComparisonSelectionSnapshot("sess-stable-empty", targets);
    expect(first).toBe(second);
    expect(first).toEqual([]);
    expect(getComparisonSelectionServerSnapshot()).toBe(
      getComparisonSelectionServerSnapshot(),
    );
  });

  it("returns a referentially stable non-empty snapshot until selection changes", () => {
    stubWindow();
    const targets = [makeTarget("a"), makeTarget("b")];
    setComparisonSelectionIds("sess-stable", ["a", "b"], targets);
    const first = getComparisonSelectionSnapshot("sess-stable", targets);
    const second = getComparisonSelectionSnapshot("sess-stable", targets);
    expect(first).toBe(second);
    expect(first).toEqual(["a", "b"]);

    setComparisonSelectionIds("sess-stable", ["a"], targets);
    const third = getComparisonSelectionSnapshot("sess-stable", targets);
    expect(third).not.toBe(first);
    expect(third).toEqual(["a"]);
  });
});

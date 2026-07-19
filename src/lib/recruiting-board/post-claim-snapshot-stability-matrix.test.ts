import { afterEach, describe, expect, it, vi } from "vitest";
import { getComparisonSelectionSnapshot } from "@/lib/recruiting-board/school-comparison-selection-client";
import { readProgressiveProfileState } from "@/lib/progressive-profile/profile-store-client";
import { getOpenedSourceIdsSnapshot } from "@/lib/recruiting-board/opened-sources-client";
import type { RecruitingTarget } from "@/lib/recruiting-board/types";

/**
 * Post-claim board mount matrix: repeated getSnapshot calls must stay
 * referentially stable (React useSyncExternalStore / error #185).
 */
function stubWindow(store: Map<string, string>) {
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

function makeTarget(id: string): RecruitingTarget {
  return {
    id,
    athleteId: "athlete",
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

describe("post-claim board snapshot stability matrix", () => {
  const store = new Map<string, string>();

  afterEach(() => {
    store.clear();
    vi.unstubAllGlobals();
  });

  it("20 pending/completed empty-store progressive profile reads stay stable", () => {
    stubWindow(store);
    const first = readProgressiveProfileState("matrix-profile");
    for (let i = 0; i < 20; i += 1) {
      expect(readProgressiveProfileState("matrix-profile")).toBe(first);
    }
  });

  it("20 comparison empty snapshots stay stable (completed board mount)", () => {
    stubWindow(store);
    const targets = [makeTarget("a"), makeTarget("b")];
    const first = getComparisonSelectionSnapshot("matrix-compare", targets);
    for (let i = 0; i < 20; i += 1) {
      expect(getComparisonSelectionSnapshot("matrix-compare", targets)).toBe(
        first,
      );
    }
  });

  it("20 opened-source empty snapshots stay stable", () => {
    stubWindow(store);
    const first = getOpenedSourceIdsSnapshot("matrix-opened");
    for (let i = 0; i < 20; i += 1) {
      expect(getOpenedSourceIdsSnapshot("matrix-opened")).toBe(first);
    }
  });

  it("5 low-concurrency interleaved store reads stay stable", () => {
    stubWindow(store);
    const targets = [makeTarget("x")];
    const profile = readProgressiveProfileState("low-c");
    const compare = getComparisonSelectionSnapshot("low-c", targets);
    const opened = getOpenedSourceIdsSnapshot("low-c");
    for (let i = 0; i < 5; i += 1) {
      expect(readProgressiveProfileState("low-c")).toBe(profile);
      expect(getComparisonSelectionSnapshot("low-c", targets)).toBe(compare);
      expect(getOpenedSourceIdsSnapshot("low-c")).toBe(opened);
    }
  });
});

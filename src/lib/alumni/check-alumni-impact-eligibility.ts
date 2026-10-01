import type { AthleteGraphContext } from "@/lib/athlete-graph/types";

export type AlumniUnlockStatus = "locked" | "in_progress" | "eligible" | "unlocked";

export interface AlumniImpactEligibility {
  status: AlumniUnlockStatus;
  unlockCondition: string;
  currentCredits: number;
  contentAssetCount: number;
  approvedPostCount: number;
  unlockKey: string;
}

/**
 * Deterministic eligibility — does not award credits, only evaluates readiness.
 * TODO: Payment / alumni fund integrations will sync fund balances externally.
 */
export function checkAlumniImpactEligibility(
  graph: AthleteGraphContext,
): AlumniImpactEligibility {
  const contentAssetCount = graph.content.assets.length;
  const approvedPostCount = graph.content.posts.filter(
    (p) => p.status === "approved" || p.status === "posted",
  ).length;
  const currentCredits = graph.brandOpportunity.alumniCredits.reduce(
    (sum, c) => sum + c.creditAmount,
    0,
  );

  const unlockCondition =
    "Complete 4 brand-safe training proof posts and 1 parent-approved athlete story clip to become eligible for an Alumni Growth Credit";
  const unlockKey = "alumni-growth-credit-v1";

  let status: AlumniUnlockStatus = "locked";
  if (contentAssetCount >= 4 && approvedPostCount >= 1) {
    status = "eligible";
  } else if (contentAssetCount >= 2) {
    status = "in_progress";
  }

  return {
    status,
    unlockCondition,
    currentCredits,
    contentAssetCount,
    approvedPostCount,
    unlockKey,
  };
}

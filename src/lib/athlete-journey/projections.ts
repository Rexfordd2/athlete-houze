import type { AthleteDataVisibility } from "@/db/schema/athlete-graph";
import {
  canReadVisibility,
  scopesForAudience,
  type GraphAudience,
} from "@/lib/athlete-graph/visibility";
import { isPassportShareSafe } from "@/lib/athlete-graph/passport-allowlist";
import type {
  JourneyCrossSystemDecision,
  JourneyEvidenceSignal,
  JourneyOverview,
} from "./types";

const RESTRICTED_RECOVERY_FAMILY: ReadonlySet<string> = new Set([
  "recovery_availability",
  "academic_life_stability",
  "mindset_behavior",
]);

/**
 * Strip decisions an audience must not see (deny-by-default).
 */
export function filterDecisionsForAudience(
  decisions: readonly JourneyCrossSystemDecision[],
  audience: GraphAudience,
): JourneyCrossSystemDecision[] {
  const scopes = scopesForAudience(audience);
  return decisions.filter((d) => canReadVisibility(d.visibility, scopes));
}

/**
 * Public / anonymous cards: no private Journey details.
 */
export function projectPublicJourneyCard(overview: JourneyOverview): {
  posture: JourneyOverview["posture"];
  shareSafeConclusions: string[];
  nextActionPublic: string;
} {
  const shareSafe = overview.evidence
    .filter((e) => e.passportShareSafe)
    .map((e) => e.title);
  return {
    posture: overview.posture === "onboarding" ? "onboarding" : overview.posture,
    shareSafeConclusions:
      shareSafe.length > 0
        ? shareSafe
        : ["No share-safe Journey conclusions yet."],
    nextActionPublic:
      overview.primaryDecision &&
      canReadVisibility(
        overview.primaryDecision.visibility,
        scopesForAudience("public_anonymous"),
      )
        ? overview.primaryDecision.yourNextActionIs
        : "Private Journey details are hidden on public cards.",
  };
}

/**
 * Recruiter views: only share-safe conclusions (never recovery/family detail).
 */
export function projectRecruiterJourneyView(overview: JourneyOverview): {
  conclusions: string[];
  evidenceTitles: string[];
  omittedRestrictedDomains: string[];
} {
  const evidenceTitles = overview.evidence
    .filter((e) => e.passportShareSafe)
    .map((e) => e.title);

  const conclusions = overview.decisions
    .filter(
      (d) =>
        d.visibility === "share_safe_passport" ||
        d.recruitingEffect.mayProposePassportPromotion,
    )
    .filter((d) => !RESTRICTED_RECOVERY_FAMILY.has(d.domain))
    .map((d) => d.whatChanged);

  return {
    conclusions:
      conclusions.length > 0
        ? conclusions
        : ["Recruiting view shows share-safe conclusions only."],
    evidenceTitles,
    omittedRestrictedDomains: [...RESTRICTED_RECOVERY_FAMILY],
  };
}

export function isEvidencePassportAllowlisted(
  row: Pick<
    JourneyEvidenceSignal,
    "visibility" | "approvalStatus" | "archivedAt"
  >,
): boolean {
  return isPassportShareSafe({
    visibility: row.visibility,
    approvalStatus: row.approvalStatus,
    archivedAt: row.archivedAt ? new Date(row.archivedAt) : null,
  });
}

/** Recovery/family decisions must never appear as commitment evidence. */
export function assertRecoveryDoesNotTouchCommitment(
  decision: JourneyCrossSystemDecision,
): boolean {
  if (decision.ruleId === "recovery_decline_workload_not_commitment") {
    return (
      decision.recruitingEffect.effectKey === "workload_guidance" &&
      decision.recruitingEffect.touchesCommitment === false
    );
  }
  return true;
}

export function mayExposeVisibilityOnSurface(
  visibility: AthleteDataVisibility,
  audience: GraphAudience,
): boolean {
  return canReadVisibility(visibility, scopesForAudience(audience));
}

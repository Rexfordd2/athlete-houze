import { isOwnedAthleteUuid } from "@/lib/auth/owned-athlete-id";
import { PUBLIC_COLLEGE_OPPORTUNITIES } from "@/lib/athlete-houze/public-college-opportunities";
import type { FootballOpportunityPreview } from "@/lib/athlete-houze/football-opportunity-graph";
import type { RecruitingEngineError } from "./recruiting-engine-contract";
import {
  PUBLIC_PREVIEW_SUPPORTED_LEVELS,
  buildPublicPreview,
} from "./public-preview-match";
import {
  buildTargetId,
  computeTargetReviewFlags,
  normalizePublicSourceUrl,
} from "./safety-gates";
import { claimLimitedMissingProof } from "./proof-readiness";
import type {
  ParsedWeeklyPackage,
  RecruitingBoardSession,
  RecruitingIntakeInput,
  RecruitingTarget,
} from "./types";

export const LIMITED_CLAIM_BOARD_NOTE =
  "Limited claim-authorized public-source matcher board. No private athlete record was created. Research saves and shortlist stay on this signed-in account; Passport and Autopilot stay locked until legal setup is complete.";

const SUPPORTED_LEVELS = new Set<string>(PUBLIC_PREVIEW_SUPPORTED_LEVELS);

export function isClaimLimitedBoardSession(
  session: Pick<RecruitingBoardSession, "intake">,
): boolean {
  return !isOwnedAthleteUuid(session.intake.athleteId);
}

export function unsupportedClaimLimitedLevels(
  desiredLevels: readonly string[] | null | undefined,
): string[] {
  const requested = (desiredLevels ?? []).map((level) => level.trim()).filter(Boolean);
  return requested.filter((level) => !SUPPORTED_LEVELS.has(level));
}

export function validateClaimLimitedIntake(
  intake: Pick<RecruitingIntakeInput, "desiredLevels">,
): RecruitingEngineError | null {
  const requested = (intake.desiredLevels ?? []).map((level) => level.trim()).filter(Boolean);
  if (requested.length === 0) {
    return {
      public_error: "Pick at least one college level this limited board can search.",
      internal_error_code: "RECRUITING_BOARD_INTAKE_UNSUPPORTED_LEVELS",
      retryable: false,
    };
  }
  const supported = requested.filter((level) => SUPPORTED_LEVELS.has(level));
  if (supported.length === 0) {
    return {
      public_error:
        "This limited board only covers college football levels in the public registry. Adjust your level selection, or use the public football preview.",
      internal_error_code: "RECRUITING_BOARD_INTAKE_UNSUPPORTED_LEVELS",
      retryable: false,
    };
  }
  return null;
}

export function buildLimitedClaimBoardPackage(
  intake: RecruitingIntakeInput,
  now: Date = new Date(),
  catalog: readonly FootballOpportunityPreview[] = PUBLIC_COLLEGE_OPPORTUNITIES,
):
  | { ok: true; package: ParsedWeeklyPackage; empty: boolean }
  | { ok: false; error: RecruitingEngineError } {
  const validation = validateClaimLimitedIntake(intake);
  if (validation) {
    return { ok: false, error: validation };
  }

  const preview = buildPublicPreview(
    {
      desiredLevels: intake.desiredLevels,
      statesRegions: intake.statesRegions,
      footballType: intake.footballType,
      position: intake.position,
      gradYear: intake.gradYear,
      currentLevel: intake.currentLevel,
    },
    catalog,
  );

  const catalogById = new Map(catalog.map((row) => [row.id, row]));

  const best25Targets: RecruitingTarget[] = preview.targets.map((target, index) => {
    const rank = index + 1;
    const catalog = catalogById.get(target.id);
    const organizationId = catalog?.id ?? target.id;
    const built: RecruitingTarget = {
      id: buildTargetId(organizationId, rank),
      athleteId: intake.athleteId,
      organizationId,
      organizationName: target.organizationName,
      opportunityLevel: catalog?.opportunityLevel ?? "college",
      bestContactPathType: catalog?.bestContactPathType ?? target.contactPathLabel,
      bestContactUrl: normalizePublicSourceUrl(target.sourceUrl),
      verificationStatus: catalog?.verificationStatus ?? "verified_recent",
      contactPriority: catalog?.contactPriority ?? "secondary",
      recheckAfter: catalog?.lastVerifiedAt ?? target.sourceCheckedAt,
      nextAction: target.nextAction,
      warnings: target.caution ?? "",
      missingProof: target.stillUnknown,
      targetTier: "best_25",
      targetRank: rank,
      pathwayType: catalog?.footballType ?? intake.footballType,
      isFallback: catalog?.contactPriority === "fallback",
      whyThisTarget: target.whyItMayFit,
      expansionTier: target.matchedOnState ? "nearby_fit" : "national_fit",
      fitReason: target.whyItMayFit,
      whyRecommended: target.whyItMayFit,
      riskWarning: target.caution ?? "",
      reviewFlags: [],
    };
    built.reviewFlags = computeTargetReviewFlags(built);
    return built;
  });

  return {
    ok: true,
    empty: best25Targets.length === 0,
    package: {
      parsedAt: now.toISOString(),
      best25Targets,
      additional75Targets: [],
      outreachDrafts: [],
      missingProof: claimLimitedMissingProof(intake),
      pathwaySummary: null,
      targetExpansionReportMd: "",
      readmeWeeklyUseMd: LIMITED_CLAIM_BOARD_NOTE,
    },
  };
}

/**
 * Deterministic athlete-facing recruiting action state from persisted package data.
 * Never expose these enum values in athlete UI copy.
 */
import { isSafeHttpUrl } from "./safety-gates";
import type { AthleteFacingWeeklyPackage, RecruitingTarget } from "./types";

export type AthleteRecruitingActionState =
  | "drafts_available"
  | "questionnaire_available"
  | "staff_directory_available"
  | "official_program_paths_only"
  | "contact_enrichment_pending"
  | "completed_empty";

export type TargetPathClass =
  | "questionnaire"
  | "staff_directory"
  | "official_program"
  | "enrichment_pending"
  | "unknown";

export type AthleteActionStateCounts = {
  bestTargetCount: number;
  draftCount: number;
  questionnaireCount: number;
  staffDirectoryCount: number;
  officialProgramPathCount: number;
  enrichmentPendingCount: number;
};

export type AthleteActionStateResult = {
  state: AthleteRecruitingActionState;
  counts: AthleteActionStateCounts;
};

function normalizePathType(raw: string): string {
  return raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

/**
 * Classify a Best target's official contact path from athlete-safe fields only.
 * Does not use outreach_ready or draft_eligible flags as proof a draft exists.
 */
export function classifyTargetPath(target: RecruitingTarget): TargetPathClass {
  const pathType = normalizePathType(target.bestContactPathType || "");
  const url = (target.bestContactUrl || "").trim();
  const hasSafeUrl = Boolean(url) && isSafeHttpUrl(url);

  if (
    /questionnaire|recruiting_form|team_contact_form|contact_form/.test(pathType)
  ) {
    return hasSafeUrl ? "questionnaire" : "enrichment_pending";
  }
  if (/staff_directory|staff_dir|directory/.test(pathType)) {
    return hasSafeUrl ? "staff_directory" : "enrichment_pending";
  }
  if (
    /football|athletics|program_page|general_athletics|official|website|web\b/.test(
      pathType,
    )
  ) {
    return hasSafeUrl ? "official_program" : "enrichment_pending";
  }
  if (!pathType || /unknown|pending|enrichment|needs_/.test(pathType)) {
    return hasSafeUrl ? "official_program" : "enrichment_pending";
  }
  return hasSafeUrl ? "official_program" : "enrichment_pending";
}

export function countBestTargetPathClasses(
  targets: RecruitingTarget[],
): Omit<AthleteActionStateCounts, "bestTargetCount" | "draftCount"> {
  let questionnaireCount = 0;
  let staffDirectoryCount = 0;
  let officialProgramPathCount = 0;
  let enrichmentPendingCount = 0;
  for (const target of targets) {
    const cls = classifyTargetPath(target);
    if (cls === "questionnaire") questionnaireCount += 1;
    else if (cls === "staff_directory") staffDirectoryCount += 1;
    else if (cls === "official_program") officialProgramPathCount += 1;
    else enrichmentPendingCount += 1;
  }
  return {
    questionnaireCount,
    staffDirectoryCount,
    officialProgramPathCount,
    enrichmentPendingCount,
  };
}

/**
 * Derive shared athlete action state from package + draftCount.
 * Prefer draftCount over outreachDrafts.length (cold paint may defer draft bodies).
 */
export function deriveAthleteRecruitingActionState(input: {
  package: AthleteFacingWeeklyPackage | null | undefined;
  draftCount?: number | null;
  status?: string | null;
}): AthleteActionStateResult {
  const pkg = input.package ?? null;
  const best = pkg?.best25Targets ?? [];
  const draftCount = Math.max(
    0,
    Number(input.draftCount ?? pkg?.outreachDrafts?.length ?? 0) || 0,
  );
  const pathCounts = countBestTargetPathClasses(best);
  const counts: AthleteActionStateCounts = {
    bestTargetCount: best.length,
    draftCount,
    ...pathCounts,
  };

  if (draftCount > 0) {
    return { state: "drafts_available", counts };
  }

  if (best.length === 0) {
    return { state: "completed_empty", counts };
  }

  if (pathCounts.questionnaireCount > 0) {
    return { state: "questionnaire_available", counts };
  }
  if (pathCounts.staffDirectoryCount > 0) {
    return { state: "staff_directory_available", counts };
  }
  if (pathCounts.officialProgramPathCount > 0) {
    return { state: "official_program_paths_only", counts };
  }
  return { state: "contact_enrichment_pending", counts };
}

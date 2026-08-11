import type { RecruitingEnginePackageResult } from "@/lib/recruiting-board/recruiting-engine-contract";
import {
  RECRUITING_ENGINE_FORBIDDEN_PACKAGE_RESULT_KEYS,
  engineResultToParsedWeeklyPackage,
  recruitingEnginePackageResultSchema,
} from "@/lib/recruiting-board/recruiting-engine-contract";
import { sanitizePackageForClient } from "@/lib/recruiting-board/safety-gates";
import { buildPublicError } from "./errors.js";

const PRIVATE_FIELD_PATTERN =
  /best_email|parent_email|parent_phone|guardian_phone|home_address|mailing_address|minor_dob|student_id|"email"\s*:|"phone"\s*:/i;

const UNSAFE_SCHEME_PATTERN = /mailto:|tel:|sms:|smsto:/i;

const GUARANTEE_PATTERN = /guaranteed?\s+scholarship|guarantee(d)?\s+offer/i;

/**
 * Apply shared safety gates and contract shape before returning a package to the main app.
 * Never includes operator docs, raw paths, or private contact fields.
 */
export function sanitizePackageResultForApi(
  result: RecruitingEnginePackageResult,
): RecruitingEnginePackageResult {
  const parsed = engineResultToParsedWeeklyPackage(result);
  const sanitizedPackage = sanitizePackageForClient(parsed);
  if (!sanitizedPackage) {
    throw new Error("Package sanitization produced an empty result.");
  }

  const rebuilt: RecruitingEnginePackageResult = {
    best_25_targets: sanitizedPackage.best25Targets,
    additional_75_targets: sanitizedPackage.additional75Targets,
    outreach_drafts: sanitizedPackage.outreachDrafts,
    missing_proof: sanitizedPackage.missingProof,
    pathway_summary: sanitizedPackage.pathwaySummary,
    package_created_at: sanitizedPackage.parsedAt,
    warnings: [...result.warnings],
    output_counts: {
      best_25: sanitizedPackage.best25Targets.length,
      additional_75: sanitizedPackage.additional75Targets.length,
      outreach_drafts: sanitizedPackage.outreachDrafts.length,
      missing_proof: sanitizedPackage.missingProof.length,
      warnings: result.warnings.length,
    },
  };

  const parsedContract = recruitingEnginePackageResultSchema.safeParse(rebuilt);
  if (!parsedContract.success) {
    throw new Error("Package result failed public contract validation.");
  }

  const safeResult = parsedContract.data as RecruitingEnginePackageResult;
  const serialized = JSON.stringify(safeResult);
  for (const key of RECRUITING_ENGINE_FORBIDDEN_PACKAGE_RESULT_KEYS) {
    if (Object.prototype.hasOwnProperty.call(safeResult, key)) {
      throw new Error(`Unsafe package result contained forbidden key: ${key}`);
    }
  }

  if (PRIVATE_FIELD_PATTERN.test(serialized)) {
    throw new Error("Unsafe package result contained private fields.");
  }
  if (UNSAFE_SCHEME_PATTERN.test(serialized)) {
    throw new Error("Unsafe package result contained outreach schemes.");
  }
  if (GUARANTEE_PATTERN.test(serialized)) {
    throw new Error("Unsafe package result contained guarantee language.");
  }

  return safeResult;
}

export function publicResultNotReadyError() {
  return buildPublicError(
    "Your recruiting board build is not finished yet.",
    "RECRUITING_ENGINE_JOB_NOT_READY",
    true,
  );
}

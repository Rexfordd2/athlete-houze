import { z } from "zod";
import {
  CURRENT_LEVEL_OPTIONS,
  FOOTBALL_TYPE_OPTIONS,
  URGENCY_OPTIONS,
} from "./intake-schema";
import type {
  MissingProofItem,
  OutreachDraft,
  ParsedWeeklyPackage,
  PathwaySummary,
  RecruitingIntakeInput,
  RecruitingTarget,
} from "./types";

export const RECRUITING_ENGINE_JOB_STATUS_VALUES = [
  "queued",
  "running",
  "completed",
  "failed",
] as const;

/** Lifecycle value for an external recruiting-engine job. */
export type RecruitingEngineJobStatusCode =
  (typeof RECRUITING_ENGINE_JOB_STATUS_VALUES)[number];

/**
 * @deprecated Use {@link RecruitingEngineJobStatusCode}. Kept for older imports.
 */
export type RecruitingEngineJobLifecycleStatus = RecruitingEngineJobStatusCode;

export interface RecruitingEngineBuildRequest {
  athlete_id: string;
  sport: string;
  position: string;
  grad_year: string;
  current_level: string;
  desired_levels: string[];
  states_regions: string[];
  country_preference: string;
  football_type: string;
  radius_miles?: number;
  academic_gpa_optional?: string;
  film_link_optional?: string;
  profile_link_optional?: string;
  urgency: string;
  notes?: string;
}

export interface RecruitingEngineCreateJobResponse {
  external_job_id: string;
  status: RecruitingEngineJobStatusCode;
  created_at: string;
  status_url?: string;
}

/**
 * @deprecated Use {@link RecruitingEngineCreateJobResponse}.
 */
export type RecruitingEngineBuildResponse = RecruitingEngineCreateJobResponse;

export interface RecruitingEngineJobStatus {
  external_job_id: string;
  status: RecruitingEngineJobStatusCode;
  created_at: string;
  updated_at: string;
  started_at?: string;
  completed_at?: string;
  failed_at?: string;
  progress_label?: string;
  public_error?: string;
  retryable?: boolean;
}

export interface RecruitingEngineOutputCounts {
  best_25: number;
  additional_75: number;
  outreach_drafts: number;
  missing_proof: number;
  warnings: number;
}

/**
 * Safe package payload returned by the external recruiting engine.
 * Operator-only docs (readme / expansion report) and engine filesystem
 * metadata are intentionally excluded.
 */
export interface RecruitingEnginePackageResult {
  best_25_targets: RecruitingTarget[];
  additional_75_targets: RecruitingTarget[];
  outreach_drafts: OutreachDraft[];
  missing_proof: MissingProofItem[];
  pathway_summary: PathwaySummary | null;
  output_counts: RecruitingEngineOutputCounts;
  warnings: string[];
  package_created_at: string;
}

export interface RecruitingEngineError {
  public_error: string;
  internal_error_code: string;
  retryable: boolean;
  status_code?: number;
}

/**
 * @deprecated Prefer {@link RecruitingEngineJobStatus} for poll payloads.
 * Package bodies are fetched from `/result`, not embedded in status.
 */
export type RecruitingEngineJobStatusResponse = RecruitingEngineJobStatus & {
  result?: RecruitingEnginePackageResult;
  error?: RecruitingEngineError;
};

const BLOCKED_PRIVATE_FIELD_KEYS = [
  "parent_email",
  "parent_phone",
  "guardian_phone",
  "home_address",
  "mailing_address",
  "phone",
  "best_email",
  "email",
  "minor_dob",
  "student_id",
] as const;

const currentLevelValues = CURRENT_LEVEL_OPTIONS.map((o) => o.value) as [
  string,
  ...string[],
];
const footballTypeValues = FOOTBALL_TYPE_OPTIONS.map((o) => o.value) as [
  string,
  ...string[],
];
const urgencyValues = URGENCY_OPTIONS.map((o) => o.value) as [
  string,
  ...string[],
];

export const recruitingEngineJobStatusCodeSchema = z.enum(
  RECRUITING_ENGINE_JOB_STATUS_VALUES,
);

export const recruitingEngineBuildRequestSchema = z
  .object({
    athlete_id: z.string().min(1),
    sport: z.string().min(1).default("football"),
    position: z
      .string()
      .min(1, "Pick your main position.")
      .max(10, "Use a short position code like WR or OL."),
    grad_year: z.string().regex(/^\d{4}$/, "Use a four-digit year like 2027."),
    current_level: z.enum(currentLevelValues),
    desired_levels: z
      .array(z.string())
      .min(1, "Pick at least one level you want to reach."),
    states_regions: z
      .array(z.string())
      .min(1, "Pick at least one state or region."),
    country_preference: z.enum(["US", "INT"]),
    football_type: z.enum(footballTypeValues),
    radius_miles: z.number().int().min(0).max(3000).optional(),
    academic_gpa_optional: z.string().max(6).optional(),
    film_link_optional: z
      .union([z.string().url(), z.literal("")])
      .optional(),
    profile_link_optional: z
      .union([z.string().url(), z.literal("")])
      .optional(),
    urgency: z.enum(urgencyValues),
    notes: z.string().max(500).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    for (const key of BLOCKED_PRIVATE_FIELD_KEYS) {
      if (Object.prototype.hasOwnProperty.call(data, key)) {
        ctx.addIssue({
          code: "custom",
          message: "Private contact fields are not allowed.",
          path: [key],
        });
      }
    }
  });

export const recruitingEngineCreateJobResponseSchema = z
  .object({
    external_job_id: z.string().min(1),
    status: recruitingEngineJobStatusCodeSchema,
    created_at: z.string().min(1),
    status_url: z.string().url().optional(),
  })
  .strict();

export const recruitingEngineJobStatusSchema = z
  .object({
    external_job_id: z.string().min(1),
    status: recruitingEngineJobStatusCodeSchema,
    created_at: z.string().min(1),
    updated_at: z.string().min(1),
    started_at: z.string().min(1).optional(),
    completed_at: z.string().min(1).optional(),
    failed_at: z.string().min(1).optional(),
    progress_label: z.string().optional(),
    public_error: z.string().optional(),
    retryable: z.boolean().optional(),
  })
  .strict();

export const recruitingEngineOutputCountsSchema = z
  .object({
    best_25: z.number().int().nonnegative(),
    additional_75: z.number().int().nonnegative(),
    outreach_drafts: z.number().int().nonnegative(),
    missing_proof: z.number().int().nonnegative(),
    warnings: z.number().int().nonnegative(),
  })
  .strict();

export const recruitingEnginePackageResultSchema = z
  .object({
    best_25_targets: z.array(z.unknown()),
    additional_75_targets: z.array(z.unknown()),
    outreach_drafts: z.array(z.unknown()),
    missing_proof: z.array(z.unknown()),
    pathway_summary: z.unknown().nullable(),
    output_counts: recruitingEngineOutputCountsSchema,
    warnings: z.array(z.string()),
    package_created_at: z.string().min(1),
  })
  .strict();

export const recruitingEngineErrorSchema = z
  .object({
    public_error: z.string().min(1),
    internal_error_code: z.string().min(1),
    retryable: z.boolean(),
    status_code: z.number().int().optional(),
  })
  .strict();

export type RecruitingEngineBuildRequestInput = z.input<
  typeof recruitingEngineBuildRequestSchema
>;
export type RecruitingEngineBuildRequestParsed = z.output<
  typeof recruitingEngineBuildRequestSchema
>;

export const RECRUITING_ENGINE_DEFAULT_SPORT = "football";

export function intakeToEngineBuildRequest(
  intake: RecruitingIntakeInput,
  sport = RECRUITING_ENGINE_DEFAULT_SPORT,
): RecruitingEngineBuildRequest {
  return {
    athlete_id: intake.athleteId,
    sport,
    position: intake.position,
    grad_year: intake.gradYear,
    current_level: intake.currentLevel,
    desired_levels: intake.desiredLevels,
    states_regions: intake.statesRegions,
    country_preference: intake.countryPreference,
    football_type: intake.footballType,
    radius_miles: intake.radiusMiles,
    academic_gpa_optional: intake.academicGpaOptional,
    film_link_optional: intake.filmLinkOptional,
    profile_link_optional: intake.profileLinkOptional,
    urgency: intake.urgency,
    notes: intake.notes,
  };
}

export function parseRecruitingEngineBuildRequest(
  input: unknown,
): RecruitingEngineBuildRequest {
  return recruitingEngineBuildRequestSchema.parse(input);
}

export function computeEngineOutputCounts(
  result: Pick<
    RecruitingEnginePackageResult,
    | "best_25_targets"
    | "additional_75_targets"
    | "outreach_drafts"
    | "missing_proof"
    | "warnings"
  >,
): RecruitingEngineOutputCounts {
  return {
    best_25: result.best_25_targets.length,
    additional_75: result.additional_75_targets.length,
    outreach_drafts: result.outreach_drafts.length,
    missing_proof: result.missing_proof.length,
    warnings: result.warnings.length,
  };
}

export function collectPackageWarnings(pkg: ParsedWeeklyPackage): string[] {
  const warnings = new Set<string>();

  for (const target of [...pkg.best25Targets, ...pkg.additional75Targets]) {
    if (target.warnings.trim()) {
      warnings.add(target.warnings.trim());
    }
    if (target.riskWarning.trim()) {
      warnings.add(target.riskWarning.trim());
    }
  }

  for (const draft of pkg.outreachDrafts) {
    if (draft.warnings.trim()) {
      warnings.add(draft.warnings.trim());
    }
  }

  return [...warnings];
}

export function parsedWeeklyPackageToEngineResult(
  pkg: ParsedWeeklyPackage,
): RecruitingEnginePackageResult {
  const warnings = collectPackageWarnings(pkg);
  const result: RecruitingEnginePackageResult = {
    best_25_targets: pkg.best25Targets,
    additional_75_targets: pkg.additional75Targets,
    outreach_drafts: pkg.outreachDrafts,
    missing_proof: pkg.missingProof,
    pathway_summary: pkg.pathwaySummary,
    warnings,
    package_created_at: pkg.parsedAt,
    output_counts: {
      best_25: 0,
      additional_75: 0,
      outreach_drafts: 0,
      missing_proof: 0,
      warnings: 0,
    },
  };
  result.output_counts = computeEngineOutputCounts(result);
  return result;
}

export function engineResultToParsedWeeklyPackage(
  result: RecruitingEnginePackageResult,
  parsedAt = result.package_created_at,
): ParsedWeeklyPackage {
  return {
    parsedAt,
    best25Targets: result.best_25_targets,
    additional75Targets: result.additional_75_targets,
    outreachDrafts: result.outreach_drafts,
    missingProof: result.missing_proof,
    pathwaySummary: result.pathway_summary,
    // Operator-only docs are not part of the external contract.
    targetExpansionReportMd: "",
    readmeWeeklyUseMd: "",
  };
}

export function isRecruitingEngineTerminalStatus(
  status: RecruitingEngineJobStatusCode,
): boolean {
  return status === "completed" || status === "failed";
}

/** Keys that must never appear on the public build-request contract. */
export const RECRUITING_ENGINE_FORBIDDEN_REQUEST_KEYS = [
  ...BLOCKED_PRIVATE_FIELD_KEYS,
  "athlete_name_optional",
  "athleteNameOptional",
  "stack",
  "stack_trace",
  "csv_path",
  "engine_root",
  "python_command",
  "run_py",
  "contact_lake_path",
] as const;

/** Keys that must never appear on the completed package-result contract. */
export const RECRUITING_ENGINE_FORBIDDEN_PACKAGE_RESULT_KEYS = [
  "readmeWeeklyUseMd",
  "readme_weekly_use_md",
  "targetExpansionReportMd",
  "target_expansion_report",
  "target_expansion_report_md",
  "csv_path",
  "csv_paths",
  "local_file_path",
  "local_file_paths",
  "run_py",
  "python_command",
  "contact_lake",
  "contact_lake_path",
  "stack",
  "stack_trace",
] as const;

export const FITMAP_EVAL_CONTRACT_VERSION = "fitmap-eval-v1";

export const FITMAP_EVAL_STALE_DAYS = 30;

export const FITMAP_FACTOR_STATUSES = [
  "aligned",
  "mixed",
  "conflict",
  "unknown",
] as const;

export type FitMapFactorStatus = (typeof FITMAP_FACTOR_STATUSES)[number];

export const FITMAP_CONFIDENCE = ["high", "medium", "low", "none"] as const;

export type FitMapConfidence = (typeof FITMAP_CONFIDENCE)[number];

export const FITMAP_DIMENSIONS = [
  "athletic_proof",
  "roster_position_opportunity",
  "coaching_staff_stability",
  "scheme_role_usage",
  "academic_alignment",
  "affordability",
  "campus_lifestyle",
  "travel_distance",
  "development_support",
  "evidence_quality",
] as const;

export type FitMapDimension = (typeof FITMAP_DIMENSIONS)[number];

export const FITMAP_SHORTLIST_STAGES = [
  "researching",
  "preparing",
  "ready_for_outreach",
  "contacted",
  "visit_planned",
  "visited",
  "decision_pending",
  "closed",
  "committed",
] as const;

export type FitMapShortlistStage = (typeof FITMAP_SHORTLIST_STAGES)[number];

export const FITMAP_EVIDENCE_CLASSES = [
  "declared",
  "observed",
  "inferred",
  "verified_feedback",
  "unverified",
] as const;

export type FitMapEvidenceClass = (typeof FITMAP_EVIDENCE_CLASSES)[number];

export const FITMAP_GUARDIAN_APPROVAL_STATES = [
  "not_required",
  "pending",
  "approved",
  "declined",
] as const;

export type FitMapGuardianApprovalState =
  (typeof FITMAP_GUARDIAN_APPROVAL_STATES)[number];

export interface FitMapHardConstraint {
  field: string;
  op: "in" | "eq" | "lte";
  values: string[];
}

export interface FitMapFactorResult {
  dimension: FitMapDimension;
  status: FitMapFactorStatus;
  explanation: string;
  athletePreferenceUsed: string;
  sourceIds: string[];
  lastVerifiedDate: string;
  confidence: FitMapConfidence;
  missingInformation: string[];
  nextVerificationAction: string;
}

export interface FitMapEvaluationSnapshot {
  contractVersion: string;
  generatedAt: string;
  staleAt: string;
  targetId: string | null;
  organizationName: string | null;
  factors: FitMapFactorResult[];
}

export interface FitMapPreferenceInput {
  id?: string;
  academicPriorities: string[];
  sportPositionPriorities: string[];
  geography: string[];
  homeState?: string | null;
  maxDistanceMiles?: number | null;
  stayInState?: boolean;
  climate?: string | null;
  campusSize?: string | null;
  cityType?: string | null;
  costMax?: number | null;
  faithCulturePreferences: string[];
  playingTimeDevelopment: string[];
  intendedMajors: string[];
  hardConstraints: FitMapHardConstraint[];
  guardianApprovalState: FitMapGuardianApprovalState;
  desiredLevels: string[];
}

export interface FitMapProgramInput {
  id?: string;
  schoolId?: string | null;
  organizationId?: string | null;
  sport: string;
  division?: string | null;
  conference?: string | null;
  officialAthleticsUrl?: string | null;
  officialRosterUrl?: string | null;
  officialStaffUrl?: string | null;
  ncaaIdentifier?: string | null;
  ipedsIdentifier?: string | null;
  verificationStatus: string;
  lastVerifiedAt?: string | null;
  schoolCity?: string | null;
  schoolState?: string | null;
}

export interface FitMapSeasonInput {
  id?: string;
  season: string;
  record?: string | null;
  postseasonResult?: string | null;
  conferenceOrDivisionChange?: string | null;
  championships?: string | null;
  sourceIds: string[];
  verificationStatus: string;
  lastVerifiedAt?: string | null;
}

export interface FitMapStaffInput {
  id?: string;
  personIdentity: string;
  role: string;
  positionGroup?: string | null;
  startedOn?: string | null;
  endedOn?: string | null;
  priorStops: string[];
  isActive: boolean;
  officialSourceUrl?: string | null;
  lastVerifiedAt?: string | null;
  verificationStatus: string;
}

export interface FitMapSystemEvidenceInput {
  id?: string;
  sport: string;
  season?: string | null;
  phaseCategory: string;
  schemeTags: string[];
  formationPersonnelTags: string[];
  tempoUsageNotes?: string | null;
  evidenceClass: FitMapEvidenceClass;
  sourceIds: string[];
  confidence: FitMapConfidence;
  lastVerifiedAt?: string | null;
}

export interface FitMapAthleteProofInput {
  position?: string | null;
  filmUrl?: string | null;
  profileUrl?: string | null;
  gpa?: string | null;
}

export interface FitMapBoardTargetInput {
  targetId: string;
  organizationName: string;
  organizationId?: string | null;
  opportunityLevel?: string | null;
  sourceUrl?: string | null;
  sourceVerification?: string | null;
  lastVerifiedDate?: string | null;
  stale?: boolean;
}

export interface EvaluateFitMapInput {
  preferences: FitMapPreferenceInput;
  program?: FitMapProgramInput | null;
  school?: {
    city?: string | null;
    state?: string | null;
    institutionType?: string | null;
    ownershipControl?: string | null;
    predominantDegree?: string | null;
    studentPopulation?: number | null;
    campusEnvironment?: string | null;
    avgNetPrice?: number | null;
    completionRate?: number | null;
    retentionRate?: number | null;
    intendedMajors?: string[] | null;
    admissionsUrl?: string | null;
    ipedsUnitid?: string | null;
    lastVerifiedAt?: string | null;
  } | null;
  seasons?: FitMapSeasonInput[];
  staff?: FitMapStaffInput[];
  systemEvidence?: FitMapSystemEvidenceInput[];
  athleteProof?: FitMapAthleteProofInput | null;
  boardTarget?: FitMapBoardTargetInput | null;
  now?: Date;
}

export function isFitMapFactorStatus(value: unknown): value is FitMapFactorStatus {
  return typeof value === "string" && (FITMAP_FACTOR_STATUSES as readonly string[]).includes(value);
}

export function isFitMapShortlistStage(value: unknown): value is FitMapShortlistStage {
  return typeof value === "string" && (FITMAP_SHORTLIST_STAGES as readonly string[]).includes(value);
}

export function isFitMapGuardianApprovalState(
  value: unknown,
): value is FitMapGuardianApprovalState {
  return (
    typeof value === "string" &&
    (FITMAP_GUARDIAN_APPROVAL_STATES as readonly string[]).includes(value)
  );
}

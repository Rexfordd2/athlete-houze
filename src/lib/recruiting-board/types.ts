export type RecruitingJobStatus =
  | "pending"
  | "running"
  | "completed"
  | "completed_empty"
  | "failed";

/** Successful terminal build statuses (targets present or honest empty). */
export function isRecruitingBuildSuccessStatus(
  status: RecruitingJobStatus | string | null | undefined,
): boolean {
  return status === "completed" || status === "completed_empty";
}

/** Active build statuses (one attempt may be in flight). */
export function isRecruitingBuildActiveStatus(
  status: RecruitingJobStatus | string | null | undefined,
): boolean {
  return status === "pending" || status === "running";
}

export type RecruitingJobStage =
  | "queued"
  | "writing_csv"
  | "backup_lake"
  | "building_map"
  | "building_package"
  | "parsing_outputs"
  | "done";

export interface RecruitingIntakeInput {
  athleteId: string;
  athleteNameOptional?: string;
  position: string;
  gradYear: string;
  currentLevel: string;
  desiredLevels: string[];
  statesRegions: string[];
  countryPreference: string;
  footballType: string;
  radiusMiles?: number;
  academicGpaOptional?: string;
  filmLinkOptional?: string;
  profileLinkOptional?: string;
  urgency: string;
  notes?: string;
}

export interface RecruitingTarget {
  id: string;
  athleteId: string;
  organizationId: string;
  organizationName: string;
  opportunityLevel: string;
  bestContactPathType: string;
  bestContactUrl: string;
  verificationStatus: string;
  contactPriority: string;
  recheckAfter: string;
  nextAction: string;
  warnings: string;
  missingProof: string;
  targetTier: string;
  targetRank: number;
  pathwayType: string;
  isFallback: boolean;
  whyThisTarget: string;
  expansionTier: string;
  fitReason: string;
  whyRecommended: string;
  riskWarning: string;
  reviewFlags: TargetReviewFlag[];
  /** College-universe program id. Present only on a verified recommendation. */
  canonicalProgramId?: string;
}

export type TargetReviewFlag = "fallback_only" | "stale" | "needs_manual_review";

export interface OutreachDraft {
  id: string;
  athleteId: string;
  organizationName: string;
  draftSubject: string;
  draftBody: string;
  followUpDays: number;
  warnings: string;
  draftOnly: true;
}

export interface MissingProofItem {
  athleteId: string;
  proofItem: string;
  priority: string;
  notes: string;
}

export interface PathwaySummary {
  athleteId: string;
  best25Count: number;
  additional75Count: number;
  fallbackCount: number;
  nearbyCount: number;
  remoteCount: number;
  internationalCount: number;
  flagAlternatives: number;
  tackleAlternatives: number;
  collegeAlternatives: number;
  proofGaps: string;
  summary: string;
  /** Targets kept after the verified-program gate. */
  verifiedRecommendationCount?: number;
  /** Engine targets dropped before the board was saved. */
  withheldCount?: number;
  /** Athlete-facing explanation when the board is shorter than the engine list. */
  eligibilityNote?: string;
}

export interface ParsedWeeklyPackage {
  parsedAt: string;
  best25Targets: RecruitingTarget[];
  additional75Targets: RecruitingTarget[];
  outreachDrafts: OutreachDraft[];
  missingProof: MissingProofItem[];
  pathwaySummary: PathwaySummary | null;
  targetExpansionReportMd: string;
  readmeWeeklyUseMd: string;
}

/**
 * Soft cap for the additional-tier list after engine expansion.
 * Safety filters (blocked schemes, invalid URLs) may yield fewer than this.
 */
export const MAX_ADDITIONAL_TARGETS = 75;

/** Athlete-facing package: operator docs omitted entirely (not blanked). */
export type AthleteFacingWeeklyPackage = Omit<
  ParsedWeeklyPackage,
  "targetExpansionReportMd" | "readmeWeeklyUseMd"
>;

export interface UrlVerification {
  targetId: string;
  sourceUrl: string;
  verifiedAt: string;
  note?: string;
}

export type WeeklyTrackerDayId = "day1" | "day2" | "day3" | "day5" | "day7";

export type WeeklyTrackerStatus = "not_started" | "in_progress" | "done";

export interface WeeklyTrackerDayState {
  status: WeeklyTrackerStatus;
  notes: string;
}

export interface WeeklyRecruitingTracker {
  days: Record<WeeklyTrackerDayId, WeeklyTrackerDayState>;
  updatedAt: string;
}

export type TargetWorkflowStatus =
  | "new"
  | "needs_review"
  | "source_verified"
  | "draft_ready"
  | "contacted_manually"
  | "follow_up_needed"
  | "replied"
  | "not_a_fit"
  | "do_not_use";

export interface TargetStatusRecord {
  targetId: string;
  status: TargetWorkflowStatus;
  updatedAt: string;
}

export type TargetStatusMap = Record<string, TargetStatusRecord>;

export type CoachTargetAction = "needs_review" | "do_not_use" | "safe_to_verify";

export interface CoachSessionNote {
  id: string;
  text: string;
  createdAt: string;
}

export interface CoachReviewWarningRow {
  targetId: string;
  organizationName: string;
  targetRank: number;
  labels: string[];
  messages: string[];
  workflowStatus: TargetWorkflowStatus;
}

export interface CoachReviewTopTarget {
  id: string;
  organizationName: string;
  targetRank: number;
  opportunityLevel: string;
  bestContactUrl: string;
  reviewFlags: TargetReviewFlag[];
}

export interface CoachReviewPayload {
  sessionId: string;
  buildStatus: {
    status: RecruitingJobStatus;
    stage: RecruitingJobStage;
    statusText: string;
    isRunning: boolean;
    isFailed: boolean;
    isDone: boolean;
    error?: string;
  };
  intakeSummary: Record<string, string>;
  outputCounts: {
    best25: number;
    additional: number;
    drafts: number;
    missingProof: number;
    manualReview: number;
    fallbackOnly: number;
    warningRows: number;
  };
  top5Targets: CoachReviewTopTarget[];
  proofChecklist: Array<{
    id: string;
    whatIsMissing: string;
    whyItMatters: string;
    howToFix: string;
    priority: string;
  }>;
  warningRows: CoachReviewWarningRow[];
  coachNotes: CoachSessionNote[];
  targets: Array<{
    id: string;
    organizationName: string;
    targetRank: number;
    workflowStatus: TargetWorkflowStatus;
    reviewFlags: TargetReviewFlag[];
    warningLabels: string[];
  }>;
  verificationProgress: ClientRecruitingPackage["verificationProgress"];
}

export const DEV_DEMO_ATHLETE_ID_PREFIX = "dev-demo-";

/** Engine adapter mode persisted on the session for durable external polling. */
export type RecruitingEngineModeStored = "local" | "external" | "dev_seed";

/** Upstream external-engine job lifecycle (distinct from athlete session status). */
export type RecruitingEngineStatusStored =
  | "queued"
  | "running"
  | "completed"
  | "failed";

export interface RecruitingBoardSession {
  id: string;
  status: RecruitingJobStatus;
  stage: RecruitingJobStage;
  createdAt: string;
  updatedAt: string;
  intake: RecruitingIntakeInput;
  jobLog: string[];
  package: ParsedWeeklyPackage | null;
  verifications: UrlVerification[];
  weeklyTracker?: WeeklyRecruitingTracker;
  targetStatuses?: TargetStatusMap;
  coachNotes?: CoachSessionNote[];
  /** Placeholder recruiting board for local demos — never real contact data. */
  isDevDemo?: boolean;
  /** Durable provenance for DB source_type — preserved across saveSession. */
  sourceType?: "dev_seed" | "local_engine" | "external_engine";
  error?: string;
  /** External recruiting-engine job id when engineMode is external. */
  externalJobId?: string | null;
  engineMode?: RecruitingEngineModeStored | null;
  engineStatus?: RecruitingEngineStatusStored | null;
  lastPolledAt?: string | null;
  nextPollAfter?: string | null;
  enginePublicError?: string | null;
  /** Server-only diagnostic code — never sent to athlete clients. */
  engineInternalErrorCode?: string | null;
  /** Signed-in owner of a public-only board when athlete_self does not exist. */
  authenticatedOwnerUserId?: string | null;
}

export interface ClientRecruitingPackage {
  sessionId: string;
  status: RecruitingJobStatus;
  stage: RecruitingJobStage;
  /** True when the session was created by the dev/demo seed helper. */
  isDevDemo?: boolean;
  package: AthleteFacingWeeklyPackage | null;
  verifications: UrlVerification[];
  verificationProgress: {
    total: number;
    verified: number;
    allVerified: boolean;
  };
  weeklyTracker: WeeklyRecruitingTracker;
  targetStatuses: TargetStatusMap;
  targetStatusProgress: {
    total: number;
    verified: number;
    draftReady: number;
    contactedManually: number;
    followUpNeeded: number;
    needsReview: number;
  };
  /**
   * Persisted outreach draft count from output_counts_json.
   * Board first-paint may omit draft bodies while still exposing this count.
   */
  draftCount?: number;
  /** True when an optional board section failed to load and was degraded. */
  optionalDegraded?: boolean;
  /**
   * Cold first-paint readiness (server-authoritative).
   * - ready: persisted Best 25 rows exist (outranks stale lifecycle status)
   * - empty: completed board with zero targets
   * - building: pending/running with no durable board yet
   * - degraded: durable board with optional metadata gaps
   * Omitted when the session failed without a durable board.
   */
  state?: "ready" | "empty" | "building" | "degraded";
  /**
   * Operator-only engine docs. Present only when
   * ENABLE_RECRUITING_BOARD_INTERNAL_DIAGNOSTICS=true.
   */
  diagnostics?: {
    targetExpansionReportMd: string;
    readmeWeeklyUseMd: string;
  };
  error?: string;
  /** Structured athlete-safe failure. Never includes stacks, tokens, or IDs. */
  failure?: import("./build-failure").ClientBuildFailure;
  /** Claim-authorized boards are limited public-registry packages. */
  boardKind?: "owned" | "claim_limited";
  /** Safe source mode for operator diagnostics and user-facing copy. */
  sourceMode?: "public_matcher" | "external_engine" | "completed_empty" | "failed";
  /** True when this public board is durably linked to the current signed-in account. */
  authenticatedOwner?: boolean;
}

export interface SessionResumeSummary {
  sessionId: string;
  createdAt: string;
  createdDateLabel: string;
  status: RecruitingJobStatus;
  isDevDemo: boolean;
  position: string;
  desiredLevelsLabel: string;
  verifiedCount: number;
  draftReadyCount: number;
  followUpNeededCount: number;
  boardHref: string;
  planHref: string;
  buildHref: string;
  canOpenPlan: boolean;
}

export type { TargetStatusProgress } from "./target-status";

/** Sessions persist in Postgres (db) when configured; local demos may use .data JSON (json). */
export const RECRUITING_BOARD_DB_MIGRATION_NOTE =
  "Recruiting board sessions use Drizzle tables (recruiting_board_*) when RECRUITING_BOARD_SESSION_STORE=db / DATABASE_URL is configured.";

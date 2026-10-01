/**
 * Public football recruiting game-plan lead magnet contracts.
 * Preview surfaces stay anonymous-safe: no contact lake dumps, no bulk lists,
 * no private athlete fields, no fictional school fallbacks.
 */

import type { RecruitingJobStatus, RecruitingJobStage } from "@/lib/recruiting-board/types";

export const FOOTBALL_PUBLIC_PREVIEW_LIMIT = 3;

/** Max engine targets scanned for the public game-plan projection (Best 25 cap). */
export const FOOTBALL_PUBLIC_TARGET_SCAN_LIMIT = 25;

/** Soft upper bound for public game-plan JSON responses (bytes, UTF-8). */
export const FOOTBALL_PUBLIC_GAME_PLAN_MAX_BYTES = 24_576;

export type FootballContactReadiness =
  | "Ready to Contact"
  | "Contact Carefully"
  | "Build First";

export type FootballRecruitingStageId =
  | "exploring"
  | "building_proof"
  | "shortlist_ready"
  | "outreach_careful"
  | "urgent_build";

export interface FootballRecruitingStageDiagnosis {
  stageId: FootballRecruitingStageId;
  label: string;
  summary: string;
}

export interface FootballProofSignal {
  id: string;
  label: string;
  present: boolean;
  note: string;
}

export interface FootballImmediateAction {
  id: string;
  title: string;
  detail: string;
  effort: "2 minutes" | "5 minutes" | "15 minutes";
}

export interface FootballPublicSchoolCard {
  targetId: string;
  organization: string;
  level: string;
  location: string;
  whyItMayFit: string;
  fitTier: string;
  sourceQuality: string;
  contactPathType: string;
  verification: string;
  lastVerified: string;
  readiness: FootballContactReadiness;
  missingProof: string;
  nextAction: string;
  warnings: string[];
}

export type FootballResultMode =
  | "preview"
  | "building"
  | "empty"
  | "engine_failed"
  | "unavailable";

export interface FootballDirectoryPreferences {
  states: string[];
  desiredLevels: string[];
  footballType: string | null;
}

export interface FootballGamePlanResult {
  sessionId: string;
  status: RecruitingJobStatus;
  stage: RecruitingJobStage;
  mode: FootballResultMode;
  recruitingStage: FootballRecruitingStageDiagnosis;
  readiness: FootballContactReadiness;
  readinessExplanation: string;
  improvementHints: string[];
  strongestProof: FootballProofSignal | null;
  proofGaps: FootballProofSignal[];
  immediateActions: FootballImmediateAction[];
  targetPreview: FootballPublicSchoolCard[];
  inspectableTargets: FootballPublicSchoolCard[];
  previewLimit: number;
  totalSafeTargetsKnown: number;
  emptyStateMessage: string | null;
  engineError: string | null;
  youthPath: boolean;
  saveUnlocks: string[];
  /** Public, non-sensitive filters used to build this board and seed the full directory. */
  directoryPreferences: FootballDirectoryPreferences;
  /** Public board is durably linked to the current signed-in account. */
  accountLinked: boolean;
}

export type FootballAnalyticsEventName =
  | "football_page_view"
  | "intake_started"
  | "intake_completed"
  | "result_viewed"
  | "board_save_started"
  | "board_saved"
  | "progressive_module_opened"
  | "progressive_module_completed"
  | "first_school_added"
  | "first_action_completed";

/** Privacy-conscious payload — no PII, names, emails, phones, URLs, or school IDs. */
export interface FootballAnalyticsPayload {
  event: FootballAnalyticsEventName;
  at: string;
  readiness?: FootballContactReadiness;
  stageId?: FootballRecruitingStageId;
  mode?: FootballResultMode;
  previewCount?: number;
  youthPath?: boolean;
  moduleId?: string;
  hasConsent?: boolean;
  guardianAcknowledged?: boolean;
}

export interface FootballSaveConsentRecord {
  consentedAt: string;
  version: "football-lead-magnet-v1";
  sessionId: string;
  youthPath: boolean;
  guardianAcknowledged: boolean;
  unlockAcknowledged: boolean;
  ageGate?: "thirteen_plus" | "under_thirteen" | "prefer_not";
  /** Privacy notice version acknowledged at save time. */
  privacyVersion?: string;
  /** Terms version acknowledged at save time. */
  termsVersion?: string;
  termsAcknowledged?: boolean;
  privacyNoticeAcknowledged?: boolean;
}

export interface BuildFootballGamePlanInput {
  sessionId: string;
  status: RecruitingJobStatus;
  stage: RecruitingJobStage;
  /** Engine Best 25 only — never fictional. */
  targets: ReadonlyArray<Record<string, unknown> | object> | null | undefined;
  verifications?: Array<{ targetId: string; verifiedAt?: string }> | null;
  missingProof?: Array<{ proofItem?: string; priority?: string; notes?: string }> | null;
  pathwaySummary?: { summary?: string; proofGaps?: string; best25Count?: number } | null;
  intake?: {
    currentLevel?: string;
    gradYear?: string;
    urgency?: string;
    filmLinkOptional?: string;
    profileLinkOptional?: string;
    academicGpaOptional?: string;
    desiredLevels?: string[];
    statesRegions?: string[];
    footballType?: string;
  } | null;
  publicError?: string | null;
  now?: Date;
  /**
   * False when the private-saving / legal-document gate is closed. The projection
   * then omits every "saving unlocks" promise instead of advertising a feature the
   * deployment cannot deliver.
   */
  privateSavingEnabled?: boolean;
  /** Public-only ownership; does not unlock private athlete data. */
  accountLinked?: boolean;
}

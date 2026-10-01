/**
 * Session Athlete Command Center — typed in-memory athlete context.
 *
 * Only authorized public recruiting-intake fields and derived public results.
 * Never persisted to PostgreSQL, D1, KV, cookies, localStorage, or logs.
 */

import type { PublicPreviewResult } from "@/lib/recruiting-board/public-preview-match";

/** Authorized intake fields that may initialize the session context. */
export type SessionAuthorizedIntake = {
  position: string;
  gradYear: string;
  currentLevel: string;
  desiredLevels: readonly string[];
  statesRegions: readonly string[];
  footballType: string;
};

export type IntakeCompletionStatus =
  | "empty"
  | "incomplete"
  | "complete";

export type EvidenceSourceType =
  | "session_intake"
  | "public_catalog"
  | "derived"
  | "synthetic_demo"
  | "unconnected"
  | "missing";

export type EvidenceConfidence =
  | "confirmed_session"
  | "public_registry"
  | "derived_deterministic"
  | "demonstration"
  | "information_needed"
  | "not_connected";

export type SurfaceId =
  | "overview"
  | "graph"
  | "passport"
  | "momentum"
  | "autopilot"
  | "recruiting_board"
  | "parent_view";

export type ScoutingGrade = "A" | "B" | "C" | "D" | "F";

export type StatusColor = "green" | "yellow" | "red";

export type SessionEvidenceItem = {
  evidenceId: string;
  label: string;
  value: string;
  source: string;
  sourceType: EvidenceSourceType;
  freshnessOrCalculatedAt: string;
  confidence: EvidenceConfidence;
  consumedBy: SurfaceId[];
};

export type SessionEvidenceRegistry = {
  items: SessionEvidenceItem[];
  calculatedAt: string;
};

export type SessionMomentumDimension = {
  id: string;
  label: string;
  status: "scored" | "completeness" | "information_needed";
  /** Present only when status is scored — never invent precision. */
  currentValue: number | null;
  plainLanguageMeaning: string;
  inputsUsed: string[];
  reasonCodes: string[];
  missingInputs: string[];
  calculatedAt: string;
  actionThatCouldChangeIt: string;
  /** True when a synthetic demo fixture contributes. */
  isDemonstration: boolean;
};

export type SessionMomentumView = {
  overallStatus: "scored" | "completeness" | "information_needed";
  overallValue: number | null;
  overallMeaning: string;
  dimensions: SessionMomentumDimension[];
  calculatedAt: string;
  label: string;
};

export type AutopilotOwner =
  | "athlete"
  | "parent"
  | "coach"
  | "trainer"
  | "operator";

export type SessionAutopilotAction = {
  id: string;
  action: string;
  reason: string;
  supportingEvidenceIds: string[];
  owner: AutopilotOwner;
  priority: "high" | "medium" | "low";
  suggestedCadence: string;
  status: "proposed" | "blocked" | "information_needed";
  dependencies: string[];
  successCondition: string;
  confidence: number;
  humanApprovalRequired: boolean;
  explanation: string;
};

export type SessionAutopilotPlan = {
  actions: SessionAutopilotAction[];
  generatedAt: string;
  notes: string[];
  performsExternalAction: false;
};

export type SessionPassportSection = {
  id: string;
  title: string;
  status: "ready" | "incomplete" | "information_needed" | "not_connected";
  summary: string;
  bullets: string[];
};

export type SessionPassportView = {
  sessionOnlyLabel: string;
  sections: SessionPassportSection[];
  scoutingGradeSummary: {
    grade: ScoutingGrade | null;
    statusColor: StatusColor | null;
    meaning: string;
  };
  calculatedAt: string;
};

export type SessionParentView = {
  whatAthleteEntered: string[];
  whatAthleteHouzeKnows: string[];
  derivedConclusions: string[];
  whySchoolsAppear: string[];
  informationStillMissing: string[];
  whatToDoNext: string[];
  whatIsNotBeingSaved: string[];
  whatIsNotGuaranteed: string[];
  sessionNotice: string;
  notScholarshipPrediction: string;
  privateSavingUnavailable: string;
  calculatedAt: string;
};

export type SessionGraphView = {
  nodes: SessionEvidenceItem[];
  edges: Array<{ from: string; to: string; label: string }>;
  unconnectedSources: Array<{ id: string; label: string; status: "Not connected" }>;
  calculatedAt: string;
};

/**
 * Immutable calculation snapshot shared by every derived surface.
 * Revising intake produces a new snapshot identity.
 */
export type SessionAthleteSnapshot = {
  readonly snapshotId: string;
  readonly intake: SessionAuthorizedIntake | null;
  readonly intakeCompletionStatus: IntakeCompletionStatus;
  readonly matching: PublicPreviewResult | null;
  readonly evidence: SessionEvidenceRegistry;
  readonly graph: SessionGraphView;
  readonly passport: SessionPassportView;
  readonly momentum: SessionMomentumView;
  readonly autopilot: SessionAutopilotPlan;
  readonly parentView: SessionParentView;
  readonly lastCalculationTime: string | null;
  readonly surfaceStatus: Record<
    SurfaceId,
    "loading" | "incomplete" | "empty" | "unavailable" | "ready"
  >;
};

export type SessionAthleteState = {
  snapshot: SessionAthleteSnapshot;
};

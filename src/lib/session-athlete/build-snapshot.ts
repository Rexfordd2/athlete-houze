/**
 * Builds one immutable calculation snapshot for every derived surface.
 */

import {
  buildPublicPreview,
  type PublicPreviewResult,
} from "@/lib/recruiting-board/public-preview-match";
import { buildSessionAutopilot } from "./autopilot";
import { buildEvidenceRegistry, buildGraphView } from "./evidence";
import { buildSessionMomentum } from "./momentum";
import { buildSessionParentView } from "./parent-view";
import { buildSessionPassport } from "./passport";
import type {
  IntakeCompletionStatus,
  SessionAthleteSnapshot,
  SessionAuthorizedIntake,
  SurfaceId,
} from "./types";

let snapshotCounter = 0;

function nextSnapshotId(calculatedAt: string): string {
  snapshotCounter += 1;
  return `snap:${snapshotCounter}:${calculatedAt}`;
}

export function normalizeAuthorizedIntake(
  input: Partial<SessionAuthorizedIntake> & Record<string, unknown>,
): SessionAuthorizedIntake | null {
  const position =
    typeof input.position === "string" ? input.position.trim().toUpperCase() : "";
  const gradYear =
    typeof input.gradYear === "string" ? input.gradYear.trim() : "";
  const currentLevel =
    typeof input.currentLevel === "string" ? input.currentLevel.trim() : "";
  const footballType =
    typeof input.footballType === "string" ? input.footballType.trim() : "";
  const desiredLevels = Array.isArray(input.desiredLevels)
    ? input.desiredLevels.map(String).filter(Boolean)
    : [];
  const statesRegions = Array.isArray(input.statesRegions)
    ? input.statesRegions.map(String).filter(Boolean)
    : [];

  if (
    !position ||
    !gradYear ||
    !currentLevel ||
    !footballType ||
    desiredLevels.length === 0 ||
    statesRegions.length === 0
  ) {
    return null;
  }

  return {
    position,
    gradYear,
    currentLevel,
    desiredLevels,
    statesRegions,
    footballType,
  };
}

function completionStatus(
  intake: SessionAuthorizedIntake | null,
): IntakeCompletionStatus {
  return intake ? "complete" : "empty";
}

function surfaceStatusFor(
  intake: SessionAuthorizedIntake | null,
  matching: PublicPreviewResult | null,
): Record<SurfaceId, SessionAthleteSnapshot["surfaceStatus"][SurfaceId]> {
  if (!intake) {
    return {
      overview: "incomplete",
      graph: "incomplete",
      passport: "incomplete",
      momentum: "incomplete",
      autopilot: "incomplete",
      recruiting_board: "incomplete",
      parent_view: "incomplete",
    };
  }
  if (!matching) {
    return {
      overview: "empty",
      graph: "empty",
      passport: "empty",
      momentum: "empty",
      autopilot: "empty",
      recruiting_board: "empty",
      parent_view: "empty",
    };
  }
  if (matching.mode === "empty") {
    return {
      overview: "ready",
      graph: "ready",
      passport: "ready",
      momentum: "ready",
      autopilot: "ready",
      recruiting_board: "empty",
      parent_view: "ready",
    };
  }
  return {
    overview: "ready",
    graph: "ready",
    passport: "ready",
    momentum: "ready",
    autopilot: "ready",
    recruiting_board: "ready",
    parent_view: "ready",
  };
}

export function buildEmptySnapshot(calculatedAt?: string): SessionAthleteSnapshot {
  const at = calculatedAt ?? "session:uninitialized";
  const intake = null;
  const matching = null;
  const evidence = buildEvidenceRegistry(intake, matching, at);
  const momentum = buildSessionMomentum({ intake, matching, evidence, calculatedAt: at });
  const autopilot = buildSessionAutopilot({
    intake,
    matching,
    evidence,
    generatedAt: at,
  });
  const passport = buildSessionPassport({
    intake,
    matching,
    evidence,
    momentum,
    autopilot,
    calculatedAt: at,
  });
  const parentView = buildSessionParentView({
    intake,
    matching,
    evidence,
    autopilot,
    calculatedAt: at,
  });

  return {
    snapshotId: "snap:empty",
    intake,
    intakeCompletionStatus: "empty",
    matching,
    evidence,
    graph: buildGraphView(evidence),
    passport,
    momentum,
    autopilot,
    parentView,
    lastCalculationTime: null,
    surfaceStatus: surfaceStatusFor(intake, matching),
  };
}

/**
 * Create a new immutable snapshot from authorized intake.
 * Always recalculates matching and every dependent surface.
 */
export function buildSessionSnapshot(
  rawIntake: Partial<SessionAuthorizedIntake> & Record<string, unknown>,
  options?: {
    /** Fixed timestamp for deterministic tests. */
    calculatedAt?: string;
    /** Optional precomputed matching (must match intake). */
    matching?: PublicPreviewResult;
  },
): SessionAthleteSnapshot {
  const calculatedAt = options?.calculatedAt ?? new Date().toISOString();
  const intake = normalizeAuthorizedIntake(rawIntake);
  const matching =
    intake == null
      ? null
      : (options?.matching ??
        buildPublicPreview({
          position: intake.position,
          gradYear: intake.gradYear,
          currentLevel: intake.currentLevel,
          desiredLevels: intake.desiredLevels,
          statesRegions: intake.statesRegions,
          footballType: intake.footballType,
        }));

  const evidence = buildEvidenceRegistry(intake, matching, calculatedAt);
  const momentum = buildSessionMomentum({ intake, matching, evidence, calculatedAt });
  const autopilot = buildSessionAutopilot({
    intake,
    matching,
    evidence,
    generatedAt: calculatedAt,
  });
  const passport = buildSessionPassport({
    intake,
    matching,
    evidence,
    momentum,
    autopilot,
    calculatedAt,
  });
  const parentView = buildSessionParentView({
    intake,
    matching,
    evidence,
    autopilot,
    calculatedAt,
  });

  return {
    snapshotId: nextSnapshotId(calculatedAt),
    intake,
    intakeCompletionStatus: completionStatus(intake),
    matching,
    evidence,
    graph: buildGraphView(evidence),
    passport,
    momentum,
    autopilot,
    parentView,
    lastCalculationTime: calculatedAt,
    surfaceStatus: surfaceStatusFor(intake, matching),
  };
}

/** Documented acceptance fixture (WR / 2027 / TX / D2+FCS / tackle). */
export const DOCUMENTED_INTAKE_FIXTURE = {
  position: "WR",
  gradYear: "2027",
  currentLevel: "high_school",
  desiredLevels: ["college_d2", "college_fcs"],
  statesRegions: ["TX"],
  footballType: "tackle",
} as const;

import { hasUsableSourceUrl } from "@/lib/recruiting-board/target-board";
import type { RecruitingBoardSession, RecruitingTarget } from "@/lib/recruiting-board/types";
import { FITMAP_DECISION_LABELS } from "./copy";

export const FITMAP_DECISIONS = ["keep", "compare", "drop", "needs_review"] as const;

export type FitMapDecisionKind = (typeof FITMAP_DECISIONS)[number];

export const FITMAP_EXPLANATION_MAX = 500;

export interface FitMapDecisionRecord {
  id: string;
  sessionId: string;
  targetId: string;
  organizationName: string;
  organizationId: string | null;
  decision: FitMapDecisionKind;
  explanation: string;
  sourceUrl: string | null;
  decidedByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export class FitMapDecisionValidationError extends Error {
  readonly code = "VALIDATION" as const;

  constructor(message: string) {
    super(message);
    this.name = "FitMapDecisionValidationError";
  }
}

export class FitMapDecisionNotFoundError extends Error {
  readonly code = "NOT_FOUND" as const;

  constructor(message = "Target is not on this Recruiting Board.") {
    super(message);
    this.name = "FitMapDecisionNotFoundError";
  }
}

export function isFitMapDecisionKind(value: unknown): value is FitMapDecisionKind {
  return typeof value === "string" && (FITMAP_DECISIONS as readonly string[]).includes(value);
}

export function parseFitMapDecisionKind(value: unknown): FitMapDecisionKind {
  if (!isFitMapDecisionKind(value)) {
    throw new FitMapDecisionValidationError("Unknown FitMap decision.");
  }
  return value;
}

export function parseFitMapExplanation(raw: unknown): string {
  if (raw == null || raw === "") return "";
  if (typeof raw !== "string") {
    throw new FitMapDecisionValidationError("Explanation must be text.");
  }
  const trimmed = raw.replace(/\r\n/g, "\n").trim();
  if (trimmed.length > FITMAP_EXPLANATION_MAX) {
    throw new FitMapDecisionValidationError(
      `Explanation must be ${FITMAP_EXPLANATION_MAX} characters or fewer.`,
    );
  }
  return trimmed;
}

/** Copy a stored board URL only. Never invent or accept a client-supplied URL. */
export function sourceUrlFromBoardTarget(target: RecruitingTarget): string | null {
  return hasUsableSourceUrl(target) ? target.bestContactUrl.trim() : null;
}

export function findBoardTargetForFitMap(
  session: RecruitingBoardSession | null | undefined,
  targetId: string,
): RecruitingTarget | null {
  const id = typeof targetId === "string" ? targetId.trim() : "";
  if (!id) return null;
  const targets = session?.package?.best25Targets;
  if (!Array.isArray(targets)) return null;
  return targets.find((target) => target && target.id === id) ?? null;
}

export function fitMapDecisionLabel(kind: FitMapDecisionKind): string {
  return FITMAP_DECISION_LABELS[kind];
}

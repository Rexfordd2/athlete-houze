import type { RecruitingBoardSession } from "@/lib/recruiting-board/types";
import {
  findBoardTargetForFitMap,
  FitMapDecisionNotFoundError,
  parseFitMapDecisionKind,
  parseFitMapExplanation,
  sourceUrlFromBoardTarget,
  type FitMapDecisionRecord,
} from "./decisions";
import type { FitMapDecisionStore } from "./store.types";

export async function upsertFitMapDecisionForBoard(input: {
  store: FitMapDecisionStore;
  session: RecruitingBoardSession;
  targetId: string;
  decision: unknown;
  explanation?: unknown;
  decidedByUserId?: string | null;
}): Promise<FitMapDecisionRecord> {
  const target = findBoardTargetForFitMap(input.session, input.targetId);
  if (!target) {
    throw new FitMapDecisionNotFoundError();
  }

  const decision = parseFitMapDecisionKind(input.decision);
  const explanation = parseFitMapExplanation(input.explanation);

  return input.store.upsert({
    sessionId: input.session.id,
    targetId: target.id,
    organizationName: target.organizationName,
    organizationId: target.organizationId ?? null,
    decision,
    explanation,
    sourceUrl: sourceUrlFromBoardTarget(target),
    decidedByUserId: input.decidedByUserId ?? null,
  });
}

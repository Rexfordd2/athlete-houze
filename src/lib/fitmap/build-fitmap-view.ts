import { buildCollegeFitShortlist } from "@/lib/recruiting-board/college-fit-shortlist";
import { listComparableTargets } from "@/lib/recruiting-board/school-comparison";
import { isRecruitingSessionIdFormat } from "@/lib/recruiting-board/session-id";
import { hasUsableSourceUrl } from "@/lib/recruiting-board/target-board";
import type { OperatorSourceMode } from "@/lib/recruiting-board/source-mode";
import type {
  RecruitingTarget,
  TargetStatusMap,
  UrlVerification,
} from "@/lib/recruiting-board/types";
import type { CollegeFitShortlistItem } from "@/lib/recruiting-board/college-fit-shortlist";

export type FitMapViewKind =
  | "no_session"
  | "invalid_session"
  | "empty_board"
  | "failed_board"
  | "ready";

export interface FitMapProvenanceNote {
  targetId: string;
  organizationName: string;
  sourceUrl: string | null;
  sourceVerification: string;
  lastVerifiedDate: string;
  officialSourceStored: boolean;
}

export type FitMapView =
  | { kind: "no_session" }
  | { kind: "invalid_session" }
  | { kind: "empty_board"; sessionId: string }
  | { kind: "failed_board"; sessionId: string }
  | {
      kind: "ready";
      sessionId: string;
      shortlist: CollegeFitShortlistItem[];
      comparableTargets: RecruitingTarget[];
      provenance: FitMapProvenanceNote[];
      boardTargetCount: number;
    };

export interface BuildFitMapViewInput {
  sessionId: string | null | undefined;
  targets?: RecruitingTarget[] | null;
  verifications?: UrlVerification[] | null;
  targetStatuses?: TargetStatusMap | null;
  boardStatus?: string | null;
  sourceMode?: OperatorSourceMode | null;
  athleteGpa?: string | null;
}

function asTargetList(targets: RecruitingTarget[] | null | undefined): RecruitingTarget[] {
  if (!Array.isArray(targets)) return [];
  return targets.filter((target) => target && typeof target === "object");
}

function provenanceForShortlist(
  shortlist: CollegeFitShortlistItem[],
  targets: RecruitingTarget[],
): FitMapProvenanceNote[] {
  const byId = new Map(targets.map((target) => [target.id, target]));
  return shortlist.map((item) => {
    const target = byId.get(item.targetId);
    const officialSourceStored = target ? hasUsableSourceUrl(target) : false;
    return {
      targetId: item.targetId,
      organizationName: item.organizationName,
      sourceUrl: officialSourceStored && target ? target.bestContactUrl.trim() : null,
      sourceVerification: item.sourceVerification,
      lastVerifiedDate: item.lastVerifiedDate,
      officialSourceStored,
    };
  });
}

/**
 * Derived FitMap from an existing board package. Does not rank, scrape, or
 * invent school facts. Empty and invalid inputs stay empty.
 */
export function buildFitMapView(input: BuildFitMapViewInput): FitMapView {
  const rawSession = typeof input.sessionId === "string" ? input.sessionId.trim() : "";
  if (!rawSession) {
    return { kind: "no_session" };
  }
  if (!isRecruitingSessionIdFormat(rawSession)) {
    return { kind: "invalid_session" };
  }

  const sessionId = rawSession.toLowerCase();
  const targets = asTargetList(input.targets);
  if (targets.length === 0) {
    if (input.boardStatus === "failed") {
      return { kind: "failed_board", sessionId };
    }
    return { kind: "empty_board", sessionId };
  }

  const shortlist = buildCollegeFitShortlist({
    targets,
    verifications: input.verifications,
    targetStatuses: input.targetStatuses,
    sourceMode: input.sourceMode,
    athleteGpa: input.athleteGpa,
  });
  const comparableTargets = listComparableTargets(targets, input.targetStatuses);

  return {
    kind: "ready",
    sessionId,
    shortlist,
    comparableTargets,
    provenance: provenanceForShortlist(shortlist, targets),
    boardTargetCount: targets.length,
  };
}

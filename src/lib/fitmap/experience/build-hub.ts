import { decideFitMapHomeAction } from "@/lib/fitmap/experience/fitmap-home-action";
import type { DecideRecruitingNextActionInput, RecruitingPrimaryAction } from "@/lib/recruiting-board/decide-recruiting-next-action";
import { isStaleTarget } from "@/lib/recruiting-board/target-board";
import type {
  MissingProofItem,
  RecruitingTarget,
} from "@/lib/recruiting-board/types";
import type { FitMapDecisionKind, FitMapDecisionRecord } from "../decisions";
import type { FitMapEvaluationSnapshot } from "../engine/types";
import type { FamilyDecisionWorkspace } from "./family-decision";
import { visitChecklistComplete } from "./family-decision";
import { FITMAP_COMPARE_PATH, FITMAP_SHORTLIST_PATH, fitMapProgramPath } from "./paths";

export interface FitMapHubAlert {
  id: string;
  title: string;
  detail: string;
  href: string;
}

export interface FitMapHubMilestone {
  id: string;
  label: string;
  complete: boolean;
}

export interface FitMapHubView {
  nextAction: RecruitingPrimaryAction;
  programLinks: Array<{ targetId: string; organizationName: string; href: string }>;
  shortlistChanges: Array<{
    targetId: string;
    organizationName: string;
    decision: FitMapDecisionKind;
  }>;
  staffAlerts: FitMapHubAlert[];
  staleAlerts: FitMapHubAlert[];
  visitPrep: FitMapHubAlert[];
  missingProof: FitMapHubAlert[];
  milestones: FitMapHubMilestone[];
}

export function buildFitMapHubView(input: {
  sessionId: string | null;
  targets?: RecruitingTarget[] | null;
  missingProof?: MissingProofItem[] | null;
  decisions?: FitMapDecisionRecord[] | null;
  evaluations?: FitMapEvaluationSnapshot[] | null;
  familyWorkspaces?: FamilyDecisionWorkspace[] | null;
  staffChangeCount?: number;
  nextActionInput?: DecideRecruitingNextActionInput;
  now?: Date;
}): FitMapHubView {
  const sessionId = input.sessionId;
  const targetCount = (input.targets ?? []).length;
  const nextAction = decideFitMapHomeAction({
    sessionId,
    status: input.nextActionInput?.status ?? (targetCount > 0 ? "completed" : null),
    targetCount,
    nextActionInput: input.nextActionInput ?? { sessionId },
  });

  const shortlistChanges = (input.decisions ?? []).map((row) => ({
    targetId: row.targetId,
    organizationName: row.organizationName,
    decision: row.decision,
  }));

  const staffAlerts: FitMapHubAlert[] =
    (input.staffChangeCount ?? 0) > 0
      ? [
          {
            id: "staff-change",
            title: "Program information may have changed",
            detail: "A source-backed staff change is waiting in the verification queue.",
            href: sessionId
              ? `${FITMAP_SHORTLIST_PATH}?session=${encodeURIComponent(sessionId)}`
              : FITMAP_SHORTLIST_PATH,
          },
        ]
      : [];

  const staleAlerts: FitMapHubAlert[] = [];
  for (const target of input.targets ?? []) {
    if (isStaleTarget(target)) {
      staleAlerts.push({
        id: `stale-${target.id}`,
        title: `${target.organizationName} needs a source recheck`,
        detail: "This board target is marked stale. Confirm the official page before you act.",
        href: fitMapProgramPath(target.id, sessionId),
      });
    }
  }
  for (const snapshot of input.evaluations ?? []) {
    if (snapshot.targetId && new Date(snapshot.staleAt).getTime() <= (input.now ?? new Date()).getTime()) {
      staleAlerts.push({
        id: `eval-stale-${snapshot.targetId}`,
        title: `${snapshot.organizationName ?? "A program"} factor reading is stale`,
        detail: "Re-open the program profile and verify official sources.",
        href: fitMapProgramPath(snapshot.targetId, sessionId),
      });
    }
  }

  const visitPrep: FitMapHubAlert[] = (input.familyWorkspaces ?? [])
    .filter((row) => row.visitChecklist.some((item) => !item.done))
    .slice(0, 3)
    .map((row) => ({
      id: `visit-${row.targetId}`,
      title: "Upcoming visit preparation",
      detail: "A family visit checklist still has open items.",
      href: (() => {
        const path = fitMapProgramPath(row.targetId, sessionId);
        return path.includes("?") ? `${path}&section=family` : `${path}?section=family`;
      })(),
    }));

  const missingProof: FitMapHubAlert[] = (input.missingProof ?? []).slice(0, 5).map((item, index) => ({
    id: `proof-${index}`,
    title: "Missing athlete proof affecting fit",
    detail: item.proofItem,
    href: sessionId
      ? `${FITMAP_COMPARE_PATH}?session=${encodeURIComponent(sessionId)}`
      : FITMAP_COMPARE_PATH,
  }));

  const workspaces = input.familyWorkspaces ?? [];
  const milestones: FitMapHubMilestone[] = [
    {
      id: "shortlist-labeled",
      label: "Family labeled at least one school",
      complete: shortlistChanges.length > 0,
    },
    {
      id: "visit-checklist",
      label: "A visit checklist is complete",
      complete: workspaces.some(visitChecklistComplete),
    },
    {
      id: "family-summary",
      label: "A family summary was created",
      complete: workspaces.some((row) => Boolean(row.summaryCreatedAt)),
    },
    {
      id: "priorities",
      label: "Athlete or parent priorities recorded",
      complete: workspaces.some(
        (row) => row.athletePriorities.trim() || row.parentPriorities.trim(),
      ),
    },
  ];

  return {
    nextAction,
    programLinks: (input.targets ?? []).map((target) => ({
      targetId: target.id,
      organizationName: target.organizationName,
      href: fitMapProgramPath(target.id, sessionId),
    })),
    shortlistChanges,
    staffAlerts,
    staleAlerts,
    visitPrep,
    missingProof,
    milestones,
  };
}

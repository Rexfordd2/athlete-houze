"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { ProfileCompletionGroups } from "@/components/progressive-profile/ProfileCompletionGroups";
import { ProgressiveProfileCard } from "@/components/progressive-profile/ProgressiveProfileCard";
import { decideProgressiveProfile } from "@/lib/progressive-profile/decide-enrichment-requests";
import {
  acknowledgeGuardianPath,
  buildRequestFromTrigger,
  completeRequest,
  createEmptyProfileState,
  dismissRequest,
  enqueueRequest,
} from "@/lib/progressive-profile/profile-state";
import {
  getProgressiveProfileServerSnapshot,
  readProgressiveProfileState,
  subscribeToProgressiveProfile,
  writeProgressiveProfileState,
} from "@/lib/progressive-profile/profile-store-client";
import type {
  ProgressiveProfileState,
  ProgressiveRuntimeContext,
} from "@/lib/progressive-profile/types";

interface ProgressiveProfilePanelProps {
  sessionId: string;
  boardBuiltAt?: string | null;
  hasShortlist?: boolean;
  missingFilmProof?: boolean;
  proofGapNextAction?: boolean;
  schoolSelectedForOutreach?: boolean;
  selectedSchoolId?: string | null;
  shareOrSaveAttempted?: boolean;
  /** Public lead magnets must omit private completion strips. */
  hideCompletionGroups?: boolean;
  onModuleOpened?: (moduleId: string) => void;
  onModuleCompleted?: (moduleId: string) => void;
}

export function ProgressiveProfilePanel({
  sessionId,
  boardBuiltAt,
  hasShortlist = false,
  missingFilmProof = false,
  proofGapNextAction = false,
  schoolSelectedForOutreach = false,
  selectedSchoolId = null,
  shareOrSaveAttempted = false,
  hideCompletionGroups = false,
  onModuleOpened,
  onModuleCompleted,
}: ProgressiveProfilePanelProps) {
  const state = useSyncExternalStore(
    (onStoreChange) => subscribeToProgressiveProfile(sessionId, onStoreChange),
    () => readProgressiveProfileState(sessionId),
    () => getProgressiveProfileServerSnapshot(sessionId),
  );

  const intakeSnapshot = state.extras.intakeSnapshot ?? null;

  const runtime: ProgressiveRuntimeContext | null = useMemo(() => {
    if (!intakeSnapshot) return null;
    return {
      now: new Date(),
      intake: {
        ...intakeSnapshot,
        boardBuiltAt: boardBuiltAt ?? intakeSnapshot.boardBuiltAt ?? null,
      },
      hasShortlist,
      missingFilmProof,
      proofGapNextAction,
      schoolSelectedForOutreach,
      selectedSchoolId,
      shareOrSaveAttempted,
    };
  }, [
    intakeSnapshot,
    boardBuiltAt,
    hasShortlist,
    missingFilmProof,
    proofGapNextAction,
    schoolSelectedForOutreach,
    selectedSchoolId,
    shareOrSaveAttempted,
  ]);

  const decision = useMemo(() => {
    if (!runtime) return null;
    return decideProgressiveProfile(state, runtime);
  }, [state, runtime]);

  const openedModuleRef = useRef<string | null>(null);

  useEffect(() => {
    const moduleId = decision?.primaryRequest?.module;
    if (!moduleId || !onModuleOpened) return;
    if (openedModuleRef.current === moduleId) return;
    openedModuleRef.current = moduleId;
    onModuleOpened(moduleId);
  }, [decision?.primaryRequest?.module, onModuleOpened]);

  if (!decision) {
    return null;
  }

  if (!decision.primaryRequest) {
    if (hideCompletionGroups) return null;
    return (
      <div className="space-y-3">
        <ProfileCompletionGroups groups={decision.completionGroups} />
      </div>
    );
  }

  const primary = decision.primaryRequest;

  function persist(next: ProgressiveProfileState) {
    writeProgressiveProfileState(next);
  }

  function ensureQueued(current: ProgressiveProfileState, now: Date) {
    if (current.requests[primary.id]) return current;
    return enqueueRequest(
      current,
      buildRequestFromTrigger(primary.triggerKey, now, {
        schoolId: primary.schoolId,
      }),
      now,
    );
  }

  function handleContinue() {
    const now = new Date();
    const current = ensureQueued(readProgressiveProfileState(sessionId), now);
    if (primary.triggerKey === "minor_saving_or_sharing_profile") {
      persist(acknowledgeGuardianPath(current, now));
      onModuleCompleted?.(primary.module);
      return;
    }
    if (primary.triggerKey === "missing_film" || primary.triggerKey === "proof_gap_next_action") {
      persist(completeRequest(current, primary.id, { filmStatus: "raw-clips" }, now));
      onModuleCompleted?.(primary.module);
      return;
    }
    if (primary.triggerKey === "missing_gpa_for_academic_fit") {
      persist(completeRequest(current, primary.id, { gpaBand: "3.0_3.4" }, now));
      onModuleCompleted?.(primary.module);
      return;
    }
    if (primary.attributeKey === "height_in") {
      persist(completeRequest(current, primary.id, { heightIn: 71 }, now));
      onModuleCompleted?.(primary.module);
      return;
    }
    if (primary.triggerKey === "suspected_barrier") {
      persist(
        completeRequest(
          current,
          primary.id,
          { barrierTags: ["schedule"], openBarrierDomains: [] },
          now,
        ),
      );
      onModuleCompleted?.(primary.module);
      return;
    }
    if (primary.triggerKey === "new_position") {
      persist(
        completeRequest(
          current,
          primary.id,
          {
            positionCraftNote: "Updated for new position",
            previousPosition: intakeSnapshot?.position,
          },
          now,
        ),
      );
      onModuleCompleted?.(primary.module);
      return;
    }
    persist(completeRequest(current, primary.id, {}, now));
    onModuleCompleted?.(primary.module);
  }

  function handleDismiss() {
    const now = new Date();
    const policy =
      primary.requirement === "required" ? "action_blocked_ack" : "soft_dismiss";
    const current = ensureQueued(readProgressiveProfileState(sessionId), now);
    persist(dismissRequest(current, primary.id, now, policy));
  }

  function handleSkipSeason() {
    const now = new Date();
    const current = ensureQueued(readProgressiveProfileState(sessionId), now);
    persist(dismissRequest(current, primary.id, now, "season_skip"));
  }

  return (
    <div className="space-y-4">
      {hideCompletionGroups ? null : (
        <ProfileCompletionGroups groups={decision.completionGroups} />
      )}
      <ProgressiveProfileCard
        request={primary}
        onContinue={handleContinue}
        onDismiss={handleDismiss}
        onSkipSeason={
          primary.dismissal === "season_skip" ? handleSkipSeason : undefined
        }
      />
      <p className="text-xs text-muted">
        Progress saves on this device. Optional asks can wait — they never block unrelated
        board work.
      </p>
      {decision.requests.length > 1 ? (
        <p className="text-xs text-muted">
          {decision.requests.length - 1} more improvement
          {decision.requests.length - 1 === 1 ? "" : "s"} waiting — shown one at a time.
        </p>
      ) : null}
    </div>
  );
}

export function emptyProgressivePanelState(sessionId: string): ProgressiveProfileState {
  return createEmptyProfileState(sessionId, new Date(0));
}

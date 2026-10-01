"use client";

import { useSyncExternalStore } from "react";
import {
  clearSessionAthlete,
  commitSessionIntake,
  getSessionAthleteState,
  subscribeSessionAthlete,
  type SessionAthleteSnapshot,
  type SessionAuthorizedIntake,
} from "@/lib/session-athlete";
import type { PublicPreviewResult } from "@/lib/recruiting-board/public-preview-match";

function getServerSnapshot() {
  return getSessionAthleteState();
}

export function useSessionAthlete() {
  const state = useSyncExternalStore(
    subscribeSessionAthlete,
    getSessionAthleteState,
    getServerSnapshot,
  );

  return {
    snapshot: state.snapshot,
    commitIntake: (
      intake: Partial<SessionAuthorizedIntake> & Record<string, unknown>,
      options?: { calculatedAt?: string; matching?: PublicPreviewResult },
    ): SessionAthleteSnapshot => commitSessionIntake(intake, options),
    resetSession: (): SessionAthleteSnapshot => clearSessionAthlete(),
  };
}

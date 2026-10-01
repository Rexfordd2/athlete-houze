"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { ProgressiveProfileExtras } from "@/lib/progressive-profile/types";
import {
  getProgressiveProfileServerSnapshot,
  readProgressiveProfileState,
  subscribeToProgressiveProfile,
} from "@/lib/progressive-profile/profile-store-client";
import { useRouter, useSearchParams } from "next/navigation";
import { useRecruitingSession } from "@/components/recruiting-board/useRecruitingSession";
import { buildFitMapView } from "@/lib/fitmap/build-fitmap-view";
import type { FitMapDecisionRecord } from "@/lib/fitmap/decisions";
import type { FitMapEvaluationSnapshot } from "@/lib/fitmap/engine";
import type { FamilyDecisionWorkspace } from "@/lib/fitmap/experience/family-decision";
import { authorizedRecruitingBoardFetch } from "@/lib/recruiting-board/authorized-board-fetch";
import { normalizeRecruitingSessionId } from "@/lib/recruiting-board/session-id";
import { writeStoredRecruitingSessionId } from "@/lib/recruiting-board/session-resume-client";

export function useFitMapExperience() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawSession = searchParams.get("session");
  const sessionId = normalizeRecruitingSessionId(rawSession);
  const {
    data,
    loading,
    error,
    failure,
    refresh,
  } = useRecruitingSession(sessionId, { surface: "board" });
  const [decisions, setDecisions] = useState<FitMapDecisionRecord[]>([]);
  const [evaluations, setEvaluations] = useState<FitMapEvaluationSnapshot[]>([]);
  const [families, setFamilies] = useState<FamilyDecisionWorkspace[]>([]);
  const [settledSessionId, setSettledSessionId] = useState<string | null>(null);
  const profileKey = sessionId ?? "fitmap-no-session";
  const progressiveProfile = useSyncExternalStore(
    useCallback(
      (onStoreChange) =>
        sessionId
          ? subscribeToProgressiveProfile(sessionId, onStoreChange)
          : () => undefined,
      [sessionId],
    ),
    useCallback(() => readProgressiveProfileState(profileKey), [profileKey]),
    useCallback(() => getProgressiveProfileServerSnapshot(profileKey), [profileKey]),
  );
  const profileExtras: ProgressiveProfileExtras | null = sessionId
    ? progressiveProfile.extras
    : null;

  useEffect(() => {
    if (sessionId) return;
    let cancelled = false;
    authorizedRecruitingBoardFetch("/api/recruiting-board/resume")
      .then(async (response) => {
        if (!response.ok) return null;
        return response.json() as Promise<{ sessionId?: string }>;
      })
      .then((body) => {
        const recovered = normalizeRecruitingSessionId(body?.sessionId);
        if (!recovered || cancelled) return;
        writeStoredRecruitingSessionId(recovered);
        const next = new URLSearchParams(searchParams.toString());
        next.set("session", recovered);
        router.replace(`${window.location.pathname}?${next.toString()}`);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [router, searchParams, sessionId]);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    const readJson = async (path: string): Promise<Record<string, unknown>> => {
      const response = await authorizedRecruitingBoardFetch(path);
      if (!response.ok) {
        throw new Error(`FitMap resource unavailable (${response.status})`);
      }
      return (await response.json()) as Record<string, unknown>;
    };

    Promise.allSettled([
      readJson(`/api/recruiting-board/${encodeURIComponent(sessionId)}/fitmap`),
      readJson(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/fitmap/evaluations`,
      ),
      readJson(`/api/recruiting-board/${encodeURIComponent(sessionId)}/fitmap/family`),
    ]).then(([decisionOutcome, evaluationOutcome, familyOutcome]) => {
      if (cancelled) return;
      const decisionJson =
        decisionOutcome.status === "fulfilled" ? decisionOutcome.value : {};
      const evaluationJson =
        evaluationOutcome.status === "fulfilled" ? evaluationOutcome.value : {};
      const familyJson = familyOutcome.status === "fulfilled" ? familyOutcome.value : {};
      setDecisions(
        Array.isArray(decisionJson.decisions)
          ? (decisionJson.decisions as FitMapDecisionRecord[])
          : [],
      );
      setEvaluations(
        Array.isArray(evaluationJson.evaluations)
          ? (evaluationJson.evaluations as FitMapEvaluationSnapshot[])
          : [],
      );
      setFamilies(
        Array.isArray(familyJson.workspaces)
          ? (familyJson.workspaces as FamilyDecisionWorkspace[])
          : [],
      );
      setSettledSessionId(sessionId);
    });
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const view = useMemo(
    () =>
      buildFitMapView({
        sessionId,
        targets: data?.package?.best25Targets,
        verifications: data?.verifications,
        targetStatuses: data?.targetStatuses,
        boardStatus: data?.status,
        sourceMode: data?.sourceMode,
      }),
    [sessionId, data],
  );

  return {
    rawSession,
    sessionId,
    data,
    loading,
    error,
    /** Classified cause, so a transient outage offers retry, not a rebuild. */
    failure,
    retry: refresh,
    view,
    decisions,
    evaluations,
    families,
    profileExtras,
    resourcesLoading: Boolean(sessionId) && settledSessionId !== sessionId,
  };
}

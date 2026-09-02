"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useRecruitingSession } from "@/components/recruiting-board/useRecruitingSession";
import { buildFitMapView } from "@/lib/fitmap/build-fitmap-view";
import type { FitMapDecisionRecord } from "@/lib/fitmap/decisions";
import type { FitMapEvaluationSnapshot } from "@/lib/fitmap/engine";
import type { FamilyDecisionWorkspace } from "@/lib/fitmap/experience/family-decision";
import { authorizedRecruitingBoardFetch } from "@/lib/recruiting-board/authorized-board-fetch";
import { normalizeRecruitingSessionId } from "@/lib/recruiting-board/session-id";

export function useFitMapExperience() {
  const searchParams = useSearchParams();
  const rawSession = searchParams.get("session");
  const sessionId = normalizeRecruitingSessionId(rawSession);
  const { data, loading, error } = useRecruitingSession(sessionId, { surface: "board" });
  const [decisions, setDecisions] = useState<FitMapDecisionRecord[]>([]);
  const [evaluations, setEvaluations] = useState<FitMapEvaluationSnapshot[]>([]);
  const [families, setFamilies] = useState<FamilyDecisionWorkspace[]>([]);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    Promise.all([
      authorizedRecruitingBoardFetch(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/fitmap`,
      ).then((res) => res.json()),
      authorizedRecruitingBoardFetch(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/fitmap/evaluations`,
      ).then((res) => res.json()),
      authorizedRecruitingBoardFetch(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/fitmap/family`,
      ).then((res) => res.json()),
    ])
      .then(([decisionJson, evalJson, familyJson]) => {
        if (cancelled) return;
        setDecisions(Array.isArray(decisionJson.decisions) ? decisionJson.decisions : []);
        setEvaluations(Array.isArray(evalJson.evaluations) ? evalJson.evaluations : []);
        setFamilies(Array.isArray(familyJson.workspaces) ? familyJson.workspaces : []);
      })
      .catch(() => undefined);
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
      }),
    [sessionId, data],
  );

  return {
    rawSession,
    sessionId,
    data,
    loading,
    error,
    view,
    decisions,
    evaluations,
    families,
  };
}

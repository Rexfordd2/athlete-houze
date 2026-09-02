"use client";

import { useEffect, useMemo, useState } from "react";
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
  const { data, loading, error } = useRecruitingSession(sessionId, { surface: "board" });
  const [decisions, setDecisions] = useState<FitMapDecisionRecord[]>([]);
  const [evaluations, setEvaluations] = useState<FitMapEvaluationSnapshot[]>([]);
  const [families, setFamilies] = useState<FamilyDecisionWorkspace[]>([]);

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
    view,
    decisions,
    evaluations,
    families,
  };
}

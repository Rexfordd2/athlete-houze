"use client";

import { useCallback, useEffect, useState } from "react";
import type { ClientRecruitingPackage, TargetWorkflowStatus } from "@/lib/recruiting-board/types";
import { writeStoredRecruitingSessionId } from "@/lib/recruiting-board/session-resume-client";

export function useRecruitingSession(sessionId: string | null) {
  const [data, setData] = useState<ClientRecruitingPackage | null>(null);
  const [loading, setLoading] = useState(Boolean(sessionId));
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (options?: { silent?: boolean }) => {
    if (!sessionId) return;
    if (!options?.silent) {
      setLoading(true);
    }
    try {
      const res = await fetch(`/api/recruiting-board/${sessionId}`);
      const json = (await res.json()) as ClientRecruitingPackage & { error?: string };
      if (!res.ok) {
        throw new Error(json.error ?? "Could not load session.");
      }
      setData(json);
      setError(null);
      writeStoredRecruitingSessionId(sessionId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load session.");
    } finally {
      if (!options?.silent) {
        setLoading(false);
      }
    }
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId) return;

    const activeSessionId = sessionId;
    let cancelled = false;

    async function load() {
      try {
        const res = await fetch(`/api/recruiting-board/${activeSessionId}`);
        const json = (await res.json()) as ClientRecruitingPackage & { error?: string };
        if (!res.ok) {
          throw new Error(json.error ?? "Could not load session.");
        }
        if (!cancelled) {
          setData(json);
          setError(null);
          writeStoredRecruitingSessionId(activeSessionId);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load session.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId || !data) return;
    if (data.status === "completed" || data.status === "failed") return;

    const timer = setInterval(() => {
      void refresh({ silent: true });
    }, 3000);

    return () => clearInterval(timer);
  }, [sessionId, data?.status, refresh, data]);

  return { data, loading, error, refresh };
}

export async function verifyTargetSource(
  sessionId: string,
  targetId: string,
  sourceUrl: string,
): Promise<ClientRecruitingPackage> {
  const res = await fetch(`/api/recruiting-board/${sessionId}/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ targetId, sourceUrl }),
  });
  const json = (await res.json()) as ClientRecruitingPackage & { error?: string };
  if (!res.ok) {
    throw new Error(json.error ?? "Verification failed.");
  }
  return json;
}

export async function updateWeeklyTrackerDay(
  sessionId: string,
  dayId: string,
  patch: { status?: string; notes?: string },
): Promise<ClientRecruitingPackage> {
  const res = await fetch(`/api/recruiting-board/${sessionId}/tracker`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ dayId, ...patch }),
  });
  const json = (await res.json()) as ClientRecruitingPackage & { error?: string };
  if (!res.ok) {
    throw new Error(json.error ?? "Could not save tracker.");
  }
  return json;
}

export async function updateTargetWorkflowStatus(
  sessionId: string,
  targetId: string,
  status: TargetWorkflowStatus,
): Promise<ClientRecruitingPackage> {
  const res = await fetch(`/api/recruiting-board/${sessionId}/target-status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ targetId, status }),
  });
  const json = (await res.json()) as ClientRecruitingPackage & { error?: string };
  if (!res.ok) {
    throw new Error(json.error ?? "Could not save target status.");
  }
  return json;
}

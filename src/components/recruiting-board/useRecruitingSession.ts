"use client";

import { useCallback, useEffect, useState } from "react";
import type { ClientRecruitingPackage, TargetWorkflowStatus } from "@/lib/recruiting-board/types";
import {
  isRecruitingBuildActiveStatus,
  isRecruitingBuildSuccessStatus,
} from "@/lib/recruiting-board/types";
import { authorizedRecruitingBoardFetch } from "@/lib/recruiting-board/authorized-board-fetch";
import { writeStoredRecruitingSessionId } from "@/lib/recruiting-board/session-resume-client";

export type RecruitingSessionSurface = "board" | "drafts" | "plan";

function boardApiUrl(
  sessionId: string,
  surface: RecruitingSessionSurface,
): string {
  if (surface === "board") {
    return `/api/recruiting-board/${sessionId}`;
  }
  return `/api/recruiting-board/${sessionId}?surface=${surface}`;
}

function buildStatusApiUrl(sessionId: string): string {
  return `/api/recruiting-board/${sessionId}/build-status`;
}

async function readRecruitingSessionJson(
  res: Response,
): Promise<ClientRecruitingPackage & { error?: string }> {
  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    throw new Error(
      res.ok
        ? "Could not load session (unexpected response)."
        : "Could not load session. Please try again.",
    );
  }
  return (await res.json()) as ClientRecruitingPackage & { error?: string };
}

export function useRecruitingSession(
  sessionId: string | null,
  options?: { surface?: RecruitingSessionSurface },
) {
  const surface: RecruitingSessionSurface = options?.surface ?? "board";
  const [data, setData] = useState<ClientRecruitingPackage | null>(null);
  const [loading, setLoading] = useState(Boolean(sessionId));
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (refreshOptions?: { silent?: boolean; syncBuild?: boolean }) => {
    if (!sessionId) return;
    if (!refreshOptions?.silent) {
      setLoading(true);
    }
    try {
      const syncBuild = refreshOptions?.syncBuild === true;
      const res = await authorizedRecruitingBoardFetch(
        syncBuild ? buildStatusApiUrl(sessionId) : boardApiUrl(sessionId, surface),
        syncBuild ? { method: "POST" } : undefined,
      );
      const json = await readRecruitingSessionJson(res);
      if (!res.ok) {
        throw new Error(json.error ?? "Could not load session.");
      }
      setData(json);
      setError(null);
      writeStoredRecruitingSessionId(sessionId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load session.");
    } finally {
      if (!refreshOptions?.silent) {
        setLoading(false);
      }
    }
  }, [sessionId, surface]);

  useEffect(() => {
    if (!sessionId) return;

    const activeSessionId = sessionId;
    let cancelled = false;

    async function load() {
      try {
        const res = await authorizedRecruitingBoardFetch(
          boardApiUrl(activeSessionId, surface),
        );
        const json = await readRecruitingSessionJson(res);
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
  }, [sessionId, surface]);

  useEffect(() => {
    if (!sessionId || !data || error) return;
    if (
      isRecruitingBuildSuccessStatus(data.status) ||
      data.status === "failed"
    ) {
      return;
    }
    if (!isRecruitingBuildActiveStatus(data.status)) return;

    // Active builds sync through the dedicated build-status path — never board GET.
    const timer = setInterval(() => {
      void refresh({ silent: true, syncBuild: true });
    }, 3000);

    return () => clearInterval(timer);
  }, [sessionId, data?.status, refresh, data, error]);

  return { data, loading, error, refresh };
}

export async function retryRecruitingBoardBuild(
  sessionId: string,
): Promise<ClientRecruitingPackage> {
  const res = await authorizedRecruitingBoardFetch(
    `/api/recruiting-board/${sessionId}/retry`,
    { method: "POST" },
  );
  const json = (await res.json()) as ClientRecruitingPackage & { error?: string };
  if (!res.ok) {
    throw new Error(json.error ?? "Could not retry your board build.");
  }
  return json;
}

export async function verifyTargetSource(
  sessionId: string,
  targetId: string,
  sourceUrl: string,
): Promise<ClientRecruitingPackage> {
  const res = await authorizedRecruitingBoardFetch(
    `/api/recruiting-board/${sessionId}/verify`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetId, sourceUrl }),
    },
  );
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
  const res = await authorizedRecruitingBoardFetch(
    `/api/recruiting-board/${sessionId}/tracker`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dayId, ...patch }),
    },
  );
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
  const res = await authorizedRecruitingBoardFetch(
    `/api/recruiting-board/${sessionId}/target-status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetId, status }),
    },
  );
  const json = (await res.json()) as ClientRecruitingPackage & { error?: string };
  if (!res.ok) {
    throw new Error(json.error ?? "Could not save target status.");
  }
  return json;
}

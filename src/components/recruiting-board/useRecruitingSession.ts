"use client";

import { useCallback, useEffect, useState } from "react";
import type { ClientRecruitingPackage, TargetWorkflowStatus } from "@/lib/recruiting-board/types";
import {
  isRecruitingBuildActiveStatus,
  isRecruitingBuildSuccessStatus,
} from "@/lib/recruiting-board/types";
import { authorizedRecruitingBoardFetch } from "@/lib/recruiting-board/authorized-board-fetch";
import { writeStoredRecruitingSessionId } from "@/lib/recruiting-board/session-resume-client";
import {
  classifySessionLoadException,
  classifySessionLoadResponse,
  malformedSessionPayloadFailure,
  type SessionLoadFailure,
} from "@/lib/recruiting-board/session-load-failure";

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

type SessionFetchOutcome =
  | { ok: true; data: ClientRecruitingPackage }
  | { ok: false; failure: SessionLoadFailure };

/**
 * Loads a session and classifies any failure by its actual cause, so a
 * transient outage is not reported the same way as a board that is gone.
 */
async function fetchRecruitingSession(
  url: string,
  init?: RequestInit,
): Promise<SessionFetchOutcome> {
  let res: Response;
  try {
    res = await authorizedRecruitingBoardFetch(url, init);
  } catch (err) {
    return { ok: false, failure: classifySessionLoadException(err) };
  }

  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return {
      ok: false,
      failure: res.ok
        ? malformedSessionPayloadFailure()
        : classifySessionLoadResponse(res.status),
    };
  }

  let json: ClientRecruitingPackage & { error?: string };
  try {
    json = (await res.json()) as ClientRecruitingPackage & { error?: string };
  } catch {
    return { ok: false, failure: malformedSessionPayloadFailure() };
  }

  if (!res.ok) {
    const failure = classifySessionLoadResponse(res.status);
    // Prefer the API's own safe message when it supplied one.
    return {
      ok: false,
      failure: json.error ? { ...failure, message: json.error } : failure,
    };
  }

  if (!json || typeof json !== "object" || typeof json.status !== "string") {
    return { ok: false, failure: malformedSessionPayloadFailure() };
  }

  return { ok: true, data: json };
}

export function useRecruitingSession(
  sessionId: string | null,
  options?: { surface?: RecruitingSessionSurface },
) {
  const surface: RecruitingSessionSurface = options?.surface ?? "board";
  const [data, setData] = useState<ClientRecruitingPackage | null>(null);
  const [loading, setLoading] = useState(Boolean(sessionId));
  const [failure, setFailure] = useState<SessionLoadFailure | null>(null);

  const refresh = useCallback(async (refreshOptions?: { silent?: boolean; syncBuild?: boolean }) => {
    if (!sessionId) return;
    if (!refreshOptions?.silent) {
      setLoading(true);
    }
    const syncBuild = refreshOptions?.syncBuild === true;
    const outcome = await fetchRecruitingSession(
      syncBuild ? buildStatusApiUrl(sessionId) : boardApiUrl(sessionId, surface),
      syncBuild ? { method: "POST" } : undefined,
    );

    if (outcome.ok) {
      setData(outcome.data);
      setFailure(null);
      writeStoredRecruitingSessionId(sessionId);
    } else {
      // Already-loaded data is kept; a failed refresh must not blank the board.
      setFailure(outcome.failure);
    }

    if (!refreshOptions?.silent) {
      setLoading(false);
    }
  }, [sessionId, surface]);

  useEffect(() => {
    if (!sessionId) return;

    const activeSessionId = sessionId;
    let cancelled = false;

    async function load() {
      const outcome = await fetchRecruitingSession(
        boardApiUrl(activeSessionId, surface),
      );
      if (cancelled) return;

      if (outcome.ok) {
        setData(outcome.data);
        setFailure(null);
        writeStoredRecruitingSessionId(activeSessionId);
      } else {
        setFailure(outcome.failure);
      }
      setLoading(false);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [sessionId, surface]);

  /*
   * A retryable failure keeps polling: the build is probably still fine and a
   * brief outage should recover on its own. A proven failure stops.
   */
  const pollingBlocked = Boolean(failure && !failure.retryable);

  useEffect(() => {
    if (!sessionId || !data || pollingBlocked) return;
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
  }, [sessionId, data?.status, refresh, data, pollingBlocked]);

  return {
    data,
    loading,
    /** Message form kept for existing consumers. */
    error: failure?.message ?? null,
    /** Classified cause, so callers can retry instead of restarting. */
    failure,
    refresh,
  };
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

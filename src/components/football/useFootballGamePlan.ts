"use client";

import { useCallback, useEffect, useState } from "react";
import type { FootballGamePlanResult } from "@/lib/football-lead-magnet/types";
import {
  readAnonymousFootballSessionId,
  writeAnonymousFootballSessionId,
} from "@/lib/football-lead-magnet/anonymous-store";

/**
 * Polls the public-safe game-plan API. Does not promote the session to
 * Recruiting Board resume storage until the athlete explicitly saves.
 */
export function useFootballGamePlan(sessionId: string | null) {
  const [data, setData] = useState<FootballGamePlanResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  const refresh = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!sessionId) return;
      if (!options?.silent) setLoading(true);
      try {
        const res = await fetch(`/api/football/game-plan/${sessionId}`);
        const json = (await res.json()) as FootballGamePlanResult & { error?: string };
        if (!res.ok) {
          throw new Error(json.error ?? "Could not load your game plan.");
        }
        setData(json);
        setLoadedFor(sessionId);
        setError(null);
        writeAnonymousFootballSessionId(sessionId);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load your game plan.");
        setLoadedFor(sessionId);
      } finally {
        if (!options?.silent) setLoading(false);
      }
    },
    [sessionId],
  );

  useEffect(() => {
    if (!sessionId) return;

    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/football/game-plan/${sessionId}`);
        const json = (await res.json()) as FootballGamePlanResult & { error?: string };
        if (!res.ok) {
          throw new Error(json.error ?? "Could not load your game plan.");
        }
        if (!cancelled) {
          setData(json);
          setLoadedFor(sessionId);
          setError(null);
          writeAnonymousFootballSessionId(sessionId!);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load your game plan.");
          setLoadedFor(sessionId);
        }
      } finally {
        if (!cancelled) setLoading(false);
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
    if (loadedFor !== sessionId) return;

    const timer = setInterval(() => {
      void refresh({ silent: true });
    }, 3000);

    return () => clearInterval(timer);
  }, [sessionId, data?.status, refresh, data, loadedFor]);

  const active = Boolean(sessionId);
  const dataForSession =
    active && loadedFor === sessionId ? data : active ? data : null;

  return {
    data: active ? dataForSession : null,
    loading: active ? loading || (sessionId !== loadedFor && !error) : false,
    error: active && loadedFor === sessionId ? error : active ? error : null,
    refresh,
    resumeAnonymousSessionId: readAnonymousFootballSessionId(),
  };
}

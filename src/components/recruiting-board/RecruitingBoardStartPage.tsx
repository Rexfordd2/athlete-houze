"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { BuildProgressPanel } from "@/components/recruiting-board/BuildProgressPanel";
import { ContinueRecruitingBoardCard } from "@/components/recruiting-board/ContinueRecruitingBoardCard";
import { DevRecruitingBoardSeedPanel } from "@/components/recruiting-board/DevRecruitingBoardSeedPanel";
import { GuidancePanel } from "@/components/recruiting-board/GuidancePanel";
import { RecruitingIntakeForm } from "@/components/recruiting-board/RecruitingIntakeForm";
import { RecruitingBoardNav } from "@/components/recruiting-board/RecruitingBoardNav";
import { SafetyBanner } from "@/components/recruiting-board/SafetyBanner";
import { WhatYouShouldDoNext } from "@/components/recruiting-board/WhatYouShouldDoNext";
import {
  retryRecruitingBoardBuild,
  useRecruitingSession,
} from "@/components/recruiting-board/useRecruitingSession";
import { authorizedRecruitingBoardFetch } from "@/lib/recruiting-board/authorized-board-fetch";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  buildReadyToActChecklist,
  decideRecruitingNextActionFromClientPackage,
} from "@/lib/recruiting-board/decide-recruiting-next-action";
import { RECRUITING_GUIDANCE } from "@/lib/recruiting-board/recruiting-guidance";
import {
  clearStoredRecruitingSessionId,
  getStoredRecruitingSessionServerSnapshot,
  readStoredRecruitingSessionId,
  subscribeToStoredRecruitingSession,
  writeStoredRecruitingSessionId,
} from "@/lib/recruiting-board/session-resume-client";
import type { SessionResumeSummary } from "@/lib/recruiting-board/session-resume-client";
import { isRecruitingBuildSuccessStatus } from "@/lib/recruiting-board/types";

function ResumeCheckingSkeleton() {
  return (
    <GlassPanel className="animate-pulse space-y-4 border border-gold/10" aria-busy="true">
      <div className="space-y-2">
        <div className="h-6 w-56 rounded-sm bg-white/10" />
        <div className="h-4 w-full max-w-md rounded-sm bg-white/5" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-10 rounded-sm bg-white/5" />
        ))}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="h-11 flex-1 rounded-sm bg-white/10" />
        <div className="h-11 flex-1 rounded-sm bg-white/5" />
      </div>
      <p className="text-xs text-muted">Loading your saved board...</p>
    </GlassPanel>
  );
}

type ResumeLoadState = "idle" | "loading" | "ready" | "unavailable";

function RecruitingBoardStartContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session");
  const forceNew = searchParams.get("new") === "1";
  const { data, loading, refresh, error: sessionError } = useRecruitingSession(sessionId);
  const [retryBusy, setRetryBusy] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  const storedSessionId = useSyncExternalStore(
    subscribeToStoredRecruitingSession,
    readStoredRecruitingSessionId,
    getStoredRecruitingSessionServerSnapshot,
  );

  const [startFresh, setStartFresh] = useState(forceNew);
  const [resumeSummary, setResumeSummary] = useState<SessionResumeSummary | null>(null);
  const [resumeFetch, setResumeFetch] = useState<{
    sessionId: string;
    state: "ready" | "unavailable";
  } | null>(null);

  const resumeTargetId = sessionId || startFresh ? null : storedSessionId;

  useEffect(() => {
    if (sessionId || startFresh || storedSessionId) return;
    let cancelled = false;
    authorizedRecruitingBoardFetch("/api/recruiting-board/resume")
      .then(async (response) => {
        if (!response.ok) return null;
        return response.json() as Promise<{ sessionId?: string }>;
      })
      .then((body) => {
        const recovered = body?.sessionId?.trim();
        if (!recovered || cancelled) return;
        writeStoredRecruitingSessionId(recovered);
        router.replace(
          `/dashboard/recruiting-board?session=${encodeURIComponent(recovered)}`,
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [router, sessionId, startFresh, storedSessionId]);
  const resumeLoadState: ResumeLoadState = !resumeTargetId
    ? "idle"
    : resumeFetch?.sessionId === resumeTargetId
      ? resumeFetch.state
      : "loading";

  const sessionUnavailable = Boolean(
    sessionId && sessionError && !data && !loading,
  );
  const isBuilding =
    Boolean(sessionId) &&
    !sessionUnavailable &&
    (!data || data.status === "pending" || data.status === "running");
  const isFailed = data?.status === "failed";
  const isCompleted = isRecruitingBuildSuccessStatus(data?.status);

  const primaryAction = useMemo(
    () =>
      decideRecruitingNextActionFromClientPackage(sessionId, data, {
        sessionUnavailable:
          sessionUnavailable || resumeLoadState === "unavailable",
      }),
    [sessionId, data, resumeLoadState, sessionUnavailable],
  );

  const readyChecklist = useMemo(
    () =>
      buildReadyToActChecklist({
        sessionId,
        status: data?.status,
        package: data?.package ?? null,
        verifications: data?.verifications ?? [],
        verificationProgress: data?.verificationProgress ?? null,
        targetStatuses: data?.targetStatuses ?? null,
        targetStatusProgress: data?.targetStatusProgress ?? null,
      }),
    [sessionId, data],
  );

  useEffect(() => {
    if (!sessionId || !isCompleted) return;
    router.replace(
      `/dashboard/recruiting-board/board?session=${encodeURIComponent(sessionId)}`,
    );
  }, [sessionId, isCompleted, router]);

  useEffect(() => {
    if (!resumeTargetId) {
      return;
    }

    const resumeSessionId = resumeTargetId;
    let cancelled = false;

    async function loadResume() {
      try {
        const res = await authorizedRecruitingBoardFetch(
          `/api/recruiting-board/resume?sessionId=${encodeURIComponent(resumeSessionId)}`,
        );
        if (!res.ok) {
          if (!cancelled) {
            clearStoredRecruitingSessionId();
            setResumeSummary(null);
            setResumeFetch({ sessionId: resumeSessionId, state: "unavailable" });
          }
          return;
        }

        const json = (await res.json()) as SessionResumeSummary;
        if (!cancelled) {
          setResumeSummary(json);
          setResumeFetch({ sessionId: resumeSessionId, state: "ready" });
        }
      } catch {
        if (!cancelled) {
          clearStoredRecruitingSessionId();
          setResumeSummary(null);
          setResumeFetch({ sessionId: resumeSessionId, state: "unavailable" });
        }
      }
    }

    void loadResume();

    return () => {
      cancelled = true;
    };
  }, [resumeTargetId]);

  function handleBuilt(id: string) {
    writeStoredRecruitingSessionId(id);
    router.replace(`/dashboard/recruiting-board?session=${encodeURIComponent(id)}`);
  }

  async function handleRetry() {
    if (!sessionId || retryBusy) return;
    setRetryBusy(true);
    setRetryError(null);
    try {
      await retryRecruitingBoardBuild(sessionId);
      await refresh({ syncBuild: true });
    } catch (err) {
      setRetryError(
        err instanceof Error ? err.message : "Could not retry your board build.",
      );
    } finally {
      setRetryBusy(false);
    }
  }

  function handleStartNewBoard() {
    clearStoredRecruitingSessionId();
    setResumeSummary(null);
    setResumeFetch(null);
    setStartFresh(true);
    router.replace("/dashboard/recruiting-board?new=1");
  }

  const showResumeChecking = resumeLoadState === "loading";
  const showResumeCard = resumeLoadState === "ready" && resumeSummary !== null;
  const showIntake =
    !sessionId &&
    resumeLoadState !== "loading" &&
    (startFresh || resumeLoadState !== "ready");

  return (
    <div className="overflow-x-hidden space-y-6">
      <header className="space-y-2">
        <h1 className="font-display text-2xl text-white md:text-3xl">
          Recruiting Board Builder
        </h1>
        <p className="max-w-2xl text-sm text-muted">
          Answer a few questions. We build your weekly target board behind the scenes.
        </p>
      </header>

      <SafetyBanner />
      <RecruitingBoardNav />

      <WhatYouShouldDoNext action={primaryAction} readyChecklist={readyChecklist} />

      {!sessionId && !showResumeChecking && !resumeSummary ? (
        <DevRecruitingBoardSeedPanel onSeeded={setResumeSummary} />
      ) : null}

      {showIntake && <GuidancePanel>{RECRUITING_GUIDANCE.intake}</GuidancePanel>}

      {showResumeChecking && <ResumeCheckingSkeleton />}

      {showResumeCard && resumeSummary ? (
        <ContinueRecruitingBoardCard
          summary={resumeSummary}
          onStartNew={handleStartNewBoard}
        />
      ) : null}

      {sessionUnavailable ? (
        <GlassPanel>
          <div role="alert" aria-live="assertive">
            <p className="text-sm text-amber-200">
              This recruiting board is unavailable. It may not exist, or this
              account cannot open it.
            </p>
            <button
              type="button"
              onClick={handleStartNewBoard}
              className="mt-3 inline-flex min-h-11 items-center rounded-sm bg-electric/20 px-4 font-hud text-xs uppercase tracking-wider text-electric focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60"
            >
              Start a new board
            </button>
          </div>
        </GlassPanel>
      ) : (retryError || sessionError) && sessionId ? (
        <GlassPanel>
          <p className="text-sm text-amber-200" role="status" aria-live="polite">
            {retryError ?? sessionError}
          </p>
        </GlassPanel>
      ) : null}

      {sessionId &&
        !sessionUnavailable &&
        data &&
        (isBuilding || isFailed || isCompleted) && (
        <BuildProgressPanel
          data={data}
          onRetry={isFailed && !retryBusy ? handleRetry : undefined}
        />
      )}
      {sessionId && !sessionUnavailable && loading && !data ? (
        <p className="text-sm text-muted" role="status" aria-live="polite">
          Loading your recruiting board…
        </p>
      ) : null}

      {showIntake && <RecruitingIntakeForm onBuilt={handleBuilt} />}
    </div>
  );
}

export function RecruitingBoardStartPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading...</p>}>
      <RecruitingBoardStartContent />
    </Suspense>
  );
}

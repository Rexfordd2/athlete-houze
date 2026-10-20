"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { BuildProgressPanel } from "@/components/recruiting-board/BuildProgressPanel";
import { ContinueRecruitingBoardCard } from "@/components/recruiting-board/ContinueRecruitingBoardCard";
import { DevRecruitingBoardSeedPanel } from "@/components/recruiting-board/DevRecruitingBoardSeedPanel";
import { GuidancePanel } from "@/components/recruiting-board/GuidancePanel";
import Link from "next/link";
import { RecruitingIntakeForm } from "@/components/recruiting-board/RecruitingIntakeForm";
import { loadActiveAthleteScope } from "@/lib/college-universe/research-saves-client";
import {
  RECRUITING_BOARD_SPORT_UNSUPPORTED_MESSAGE,
  recruitingBoardSupportsSport,
} from "@/lib/recruiting-board/sport-support";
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
import {
  classifySessionLoadException,
  classifySessionLoadResponse,
  malformedSessionPayloadFailure,
  type SessionLoadFailure,
} from "@/lib/recruiting-board/session-load-failure";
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

type ResumeLoadState = "idle" | "loading" | "ready" | "retryable" | "unavailable";

function RecruitingBoardStartContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session");
  const forceNew = searchParams.get("new") === "1";
  const {
    data,
    loading,
    refresh,
    error: sessionError,
    failure: sessionFailure,
  } = useRecruitingSession(sessionId);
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
    state: "ready" | "retryable" | "unavailable";
    failure?: SessionLoadFailure;
  } | null>(null);
  const [resumeAttempt, setResumeAttempt] = useState(0);

  const resumeTargetId = sessionId || startFresh ? null : storedSessionId;
  const [activeSport, setActiveSport] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    void loadActiveAthleteScope().then((scope) => {
      if (!cancelled) setActiveSport(scope.ok ? scope.primarySport : null);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const sportUnsupported =
    typeof activeSport === "string" && !recruitingBoardSupportsSport(activeSport);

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

  /*
   * "Unavailable" is reserved for a board proven gone or not ours. A retryable
   * failure keeps the board in play and offers a retry instead.
   */
  const sessionUnavailable = Boolean(
    sessionId && sessionFailure && !sessionFailure.retryable && !data && !loading,
  );
  const sessionRetryable = Boolean(
    sessionId && sessionFailure?.retryable && !data && !loading,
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
        // A retryable failure is unavailable data, not a missing board.
        sessionUnavailable:
          sessionUnavailable ||
          resumeLoadState === "unavailable" ||
          resumeLoadState === "retryable",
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

    /**
     * A transient failure keeps the stored session and offers a retry. Only a
     * response that proves the board is gone, or is not this account's, clears
     * the stored selector — otherwise a brief outage would look like deletion.
     */
    function applyFailure(failure: SessionLoadFailure) {
      if (cancelled) return;
      if (failure.clearStoredSession) {
        clearStoredRecruitingSessionId();
      }
      setResumeSummary(null);
      setResumeFetch({
        sessionId: resumeSessionId,
        state: failure.retryable ? "retryable" : "unavailable",
        failure,
      });
    }

    async function loadResume() {
      let res: Response;
      try {
        res = await authorizedRecruitingBoardFetch(
          `/api/recruiting-board/resume?sessionId=${encodeURIComponent(resumeSessionId)}`,
        );
      } catch (err) {
        applyFailure(classifySessionLoadException(err));
        return;
      }

      if (!res.ok) {
        applyFailure(classifySessionLoadResponse(res.status));
        return;
      }

      let json: SessionResumeSummary;
      try {
        json = (await res.json()) as SessionResumeSummary;
      } catch {
        applyFailure(malformedSessionPayloadFailure());
        return;
      }

      if (!json || typeof json !== "object" || typeof json.sessionId !== "string") {
        applyFailure(malformedSessionPayloadFailure());
        return;
      }

      if (!cancelled) {
        setResumeSummary(json);
        setResumeFetch({ sessionId: resumeSessionId, state: "ready" });
      }
    }

    void loadResume();

    return () => {
      cancelled = true;
    };
  }, [resumeTargetId, resumeAttempt]);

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

  /** Starting over is always an explicit choice, never an automatic recovery. */
  function handleStartNewBoard() {
    clearStoredRecruitingSessionId();
    setResumeSummary(null);
    setResumeFetch(null);
    setStartFresh(true);
    router.replace("/dashboard/recruiting-board?new=1");
  }

  function handleRetryResume() {
    setResumeFetch(null);
    setResumeAttempt((attempt) => attempt + 1);
  }

  const showResumeChecking = resumeLoadState === "loading";
  const showResumeCard = resumeLoadState === "ready" && resumeSummary !== null;
  const resumeFailure =
    resumeFetch?.sessionId === resumeTargetId ? (resumeFetch.failure ?? null) : null;
  /*
   * A retryable failure keeps a saved board in play, so intake is not offered
   * yet — that would invite the athlete to rebuild work they still have.
   */
  const showIntake =
    !sessionId &&
    resumeLoadState !== "loading" &&
    resumeLoadState !== "retryable" &&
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

      {activeSport !== undefined && !sportUnsupported ? (
        <WhatYouShouldDoNext action={primaryAction} readyChecklist={readyChecklist} />
      ) : null}

      {!sessionId && !showResumeChecking && !resumeSummary ? (
        <DevRecruitingBoardSeedPanel onSeeded={setResumeSummary} />
      ) : null}

      {showIntake && !sportUnsupported ? (
        <GuidancePanel>{RECRUITING_GUIDANCE.intake}</GuidancePanel>
      ) : null}

      {showResumeChecking && <ResumeCheckingSkeleton />}

      {showResumeCard && resumeSummary ? (
        <ContinueRecruitingBoardCard
          summary={resumeSummary}
          onStartNew={handleStartNewBoard}
        />
      ) : null}

      {resumeLoadState === "retryable" && resumeFailure ? (
        <GlassPanel>
          <div role="status" aria-live="polite" className="space-y-3">
            <p className="text-sm text-amber-200">{resumeFailure.message}</p>
            <p className="text-xs text-muted">
              Your saved board is still there. Retrying loads it — it does not
              start over.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={handleRetryResume}
                className="inline-flex min-h-11 items-center justify-center rounded-sm bg-gold/20 px-4 font-hud text-xs uppercase tracking-wider text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
              >
                Retry loading my board
              </button>
              <button
                type="button"
                onClick={handleStartNewBoard}
                className="inline-flex min-h-11 items-center justify-center rounded-sm border border-white/20 px-4 font-hud text-xs uppercase tracking-wider text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              >
                Start a new board instead
              </button>
            </div>
          </div>
        </GlassPanel>
      ) : null}

      {resumeLoadState === "unavailable" && resumeFailure ? (
        <GlassPanel>
          <div role="alert" aria-live="assertive" className="space-y-3">
            <p className="text-sm text-amber-200">{resumeFailure.message}</p>
            <button
              type="button"
              onClick={handleStartNewBoard}
              className="inline-flex min-h-11 items-center rounded-sm bg-electric/20 px-4 font-hud text-xs uppercase tracking-wider text-electric focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60"
            >
              Start a new board
            </button>
          </div>
        </GlassPanel>
      ) : null}

      {sessionUnavailable ? (
        <GlassPanel>
          <div role="alert" aria-live="assertive">
            <p className="text-sm text-amber-200">
              {sessionFailure?.message ??
                "This recruiting board is unavailable. It may not exist, or this account cannot open it."}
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
      ) : sessionRetryable ? (
        <GlassPanel>
          <div role="status" aria-live="polite" className="space-y-3">
            <p className="text-sm text-amber-200">{sessionFailure?.message}</p>
            <p className="text-xs text-muted">
              Nothing was lost. Retrying reloads this board.
            </p>
            <button
              type="button"
              onClick={() => void refresh()}
              className="inline-flex min-h-11 items-center rounded-sm bg-gold/20 px-4 font-hud text-xs uppercase tracking-wider text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Retry loading my board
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

      {showIntake && sportUnsupported ? (
        <GlassPanel>
          <div role="status" data-testid="recruiting-board-sport-unsupported" className="space-y-3">
            <p className="text-sm text-amber-200">{RECRUITING_BOARD_SPORT_UNSUPPORTED_MESSAGE}</p>
            <p className="text-xs text-muted">
              Recruiting FitMap research and the shortlist still work for every sport. They save
              colleges to look into; they are not matches.
            </p>
            <Link
              href="/dashboard/recruiting-fitmap/colleges?scope=all"
              className="inline-flex min-h-11 items-center rounded-sm bg-electric/20 px-4 font-hud text-xs uppercase tracking-wider text-electric focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60"
            >
              Research all colleges
            </Link>
          </div>
        </GlassPanel>
      ) : null}
      {showIntake && activeSport !== undefined && !sportUnsupported ? (
        <RecruitingIntakeForm onBuilt={handleBuilt} />
      ) : null}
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

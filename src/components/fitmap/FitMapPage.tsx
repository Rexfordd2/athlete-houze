"use client";

import Link from "next/link";
import { Suspense, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { FitMapDecisionList } from "@/components/fitmap/FitMapDecisionList";
import { FitMapFactorPanel } from "@/components/fitmap/FitMapFactorPanel";
import { CollegeFitShortlist } from "@/components/recruiting-board/CollegeFitShortlist";
import { CompareTopSchools } from "@/components/recruiting-board/CompareTopSchools";
import { RecruitingBoardNav } from "@/components/recruiting-board/RecruitingBoardNav";
import { SafetyBanner } from "@/components/recruiting-board/SafetyBanner";
import { useRecruitingSession } from "@/components/recruiting-board/useRecruitingSession";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { RECRUITING_BOARD_START_PATH } from "@/lib/athlete-houze/athlete-nav";
import {
  FITMAP_DISCLAIMER,
  FITMAP_EMPTY_BOARD_COPY,
  FITMAP_FAILED_BOARD_COPY,
  FITMAP_INTRO,
  FITMAP_INVALID_SESSION_COPY,
  FITMAP_LOAD_ERROR_COPY,
  FITMAP_NO_SESSION_COPY,
  FITMAP_PROVENANCE_INTRO,
  buildFitMapView,
  type FitMapProvenanceNote,
} from "@/lib/fitmap";
import { normalizeRecruitingSessionId } from "@/lib/recruiting-board/session-id";
import { isRecruitingBuildActiveStatus } from "@/lib/recruiting-board/types";

function boardHref(sessionId: string | null): string {
  if (!sessionId) return RECRUITING_BOARD_START_PATH;
  return `${RECRUITING_BOARD_START_PATH}?session=${encodeURIComponent(sessionId)}`;
}

function BoardCta({ sessionId, label }: { sessionId: string | null; label: string }) {
  return (
    <Link
      href={boardHref(sessionId)}
      prefetch={false}
      className="inline-flex min-h-11 items-center text-gold underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
    >
      {label}
    </Link>
  );
}

function FitMapProvenanceList({ notes }: { notes: FitMapProvenanceNote[] }) {
  if (notes.length === 0) {
    return (
      <GlassPanel>
        <p className="text-sm text-muted">
          No shortlist sources to show yet. Eligible board targets appear here after the
          shortlist has at least one school.
        </p>
      </GlassPanel>
    );
  }

  return (
    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {notes.map((note) => (
        <li key={note.targetId}>
          <GlassPanel className="space-y-2">
            <h3 className="font-display text-lg text-white">{note.organizationName}</h3>
            <p className="text-xs text-white/80">
              <span className="font-hud uppercase tracking-wider text-muted">
                Source verification:{" "}
              </span>
              {note.sourceVerification}
            </p>
            <p className="text-xs text-white/80">
              <span className="font-hud uppercase tracking-wider text-muted">
                Last verified:{" "}
              </span>
              {note.lastVerifiedDate}
            </p>
            {note.sourceUrl ? (
              <a
                href={note.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center break-all text-sm text-gold underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
              >
                Open official source
              </a>
            ) : (
              <p className="text-sm text-muted">
                No official source URL is stored on this target yet. Confirm the program
                page from the Recruiting Board before outreach.
              </p>
            )}
          </GlassPanel>
        </li>
      ))}
    </ul>
  );
}

function FitMapContent() {
  const searchParams = useSearchParams();
  const rawSession = searchParams.get("session");
  const sessionId = normalizeRecruitingSessionId(rawSession);
  const hasRawSession = Boolean(rawSession?.trim());
  const invalidSession = hasRawSession && !sessionId;
  const { data, loading, error } = useRecruitingSession(invalidSession ? null : sessionId, {
    surface: "board",
  });

  const view = useMemo(
    () =>
      buildFitMapView({
        sessionId: invalidSession ? rawSession : sessionId,
        targets: data?.package?.best25Targets,
        verifications: data?.verifications,
        targetStatuses: data?.targetStatuses,
        boardStatus: data?.status,
        sourceMode: data?.sourceMode,
      }),
    [invalidSession, rawSession, sessionId, data],
  );

  if (invalidSession || view.kind === "invalid_session") {
    return (
      <GlassPanel className="space-y-3">
        <p className="text-sm text-muted">{FITMAP_INVALID_SESSION_COPY}</p>
        <BoardCta sessionId={null} label="Open Recruiting Board" />
      </GlassPanel>
    );
  }

  if (!sessionId || view.kind === "no_session") {
    return (
      <GlassPanel className="space-y-3">
        <p className="text-sm text-muted">{FITMAP_NO_SESSION_COPY}</p>
        <BoardCta sessionId={null} label="Open Recruiting Board" />
      </GlassPanel>
    );
  }

  if (loading && !data) {
    return (
      <p className="text-sm text-muted" role="status" aria-live="polite">
        Loading FitMap from your Recruiting Board…
      </p>
    );
  }

  if (
    data &&
    isRecruitingBuildActiveStatus(data.status) &&
    !(data.package?.best25Targets?.length)
  ) {
    return (
      <p className="text-sm text-muted" role="status" aria-live="polite">
        Your board is still building. FitMap will appear when targets are ready.
      </p>
    );
  }

  if (error && !data) {
    return (
      <GlassPanel className="space-y-3">
        <p className="text-sm text-red-300">{error}</p>
        <p className="text-sm text-muted">{FITMAP_LOAD_ERROR_COPY}</p>
        <BoardCta sessionId={sessionId} label="Return to Recruiting Board" />
      </GlassPanel>
    );
  }

  if (view.kind === "empty_board") {
    return (
      <GlassPanel className="space-y-3">
        <p className="text-sm text-muted">{FITMAP_EMPTY_BOARD_COPY}</p>
        <BoardCta sessionId={sessionId} label="Open this Recruiting Board" />
      </GlassPanel>
    );
  }

  if (view.kind === "failed_board") {
    return (
      <GlassPanel className="space-y-3">
        <div role="alert" aria-live="assertive">
          <p className="text-sm text-amber-200">{FITMAP_FAILED_BOARD_COPY}</p>
        </div>
        <BoardCta sessionId={sessionId} label="Return to Recruiting Board" />
      </GlassPanel>
    );
  }

  return (
    <div className="space-y-8">
      <p className="text-sm text-muted">
        {view.boardTargetCount} board target{view.boardTargetCount === 1 ? "" : "s"} in this
        session. FitMap does not re-rank board order.
      </p>
      <CollegeFitShortlist items={view.shortlist} />
      <FitMapDecisionList key={sessionId} sessionId={sessionId} items={view.shortlist} />
      <FitMapFactorPanel key={`${sessionId}-factors`} sessionId={sessionId} />
      <CompareTopSchools
        sessionId={sessionId}
        targets={data?.package?.best25Targets ?? []}
        verifications={data?.verifications ?? []}
        targetStatuses={data?.targetStatuses ?? {}}
        missingProof={data?.package?.missingProof ?? []}
        intake={null}
      />
      <section className="space-y-3" aria-labelledby="fitmap-provenance-heading">
        <h2 id="fitmap-provenance-heading" className="font-display text-xl text-white">
          Official source notes
        </h2>
        <p className="max-w-3xl text-sm text-muted">{FITMAP_PROVENANCE_INTRO}</p>
        <FitMapProvenanceList notes={view.provenance} />
      </section>
    </div>
  );
}

export function FitMapPage() {
  return (
    <div className="space-y-6 overflow-x-hidden">
      <RecruitingBoardNav />
      <div className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">Recruiting FitMap</p>
        <p className="max-w-3xl text-sm text-muted">{FITMAP_INTRO}</p>
      </div>
      <SafetyBanner />
      <Suspense
        fallback={
          <p className="text-sm text-muted" role="status">
            Loading FitMap…
          </p>
        }
      >
        <FitMapContent />
      </Suspense>
      <p className="max-w-4xl text-xs leading-relaxed text-muted">{FITMAP_DISCLAIMER}</p>
    </div>
  );
}

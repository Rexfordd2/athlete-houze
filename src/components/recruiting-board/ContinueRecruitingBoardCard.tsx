import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { getContinueBoardHref, type SessionResumeSummary } from "@/lib/recruiting-board/session-resume-client";
import { cn } from "@/lib/cn";

interface ContinueRecruitingBoardCardProps {
  summary: SessionResumeSummary;
  onStartNew: () => void;
}

export function ContinueRecruitingBoardCard({
  summary,
  onStartNew,
}: ContinueRecruitingBoardCardProps) {
  const continueHref = getContinueBoardHref(summary);

  return (
    <GlassPanel className="space-y-4 border border-gold/20">
      <div className="space-y-1">
        <h2 className="font-display text-xl text-white">Continue your recruiting board</h2>
        {summary.isDevDemo ? (
          <p className="inline-flex rounded-sm border border-violet-400/30 bg-violet-500/10 px-2 py-0.5 text-xs font-medium uppercase tracking-wide text-violet-200">
            Dev demo
          </p>
        ) : null}
        <p className="text-sm text-muted">
          Pick up where you left off, or start a fresh board.
        </p>
      </div>

      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted">Created</dt>
          <dd className="text-white">{summary.createdDateLabel}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Position</dt>
          <dd className="text-white">{summary.position}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-xs text-muted">Desired level</dt>
          <dd className="text-white">{summary.desiredLevelsLabel}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Confirmed current</dt>
          <dd className="text-white">{summary.verifiedCount}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Draft ready</dt>
          <dd className="text-white">{summary.draftReadyCount}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Follow-up needed</dt>
          <dd className="text-white">{summary.followUpNeededCount}</dd>
        </div>
      </dl>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Link
          href={continueHref}
          className={cn(
            "inline-flex min-h-11 flex-1 items-center justify-center rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 text-sm font-medium text-gold hover:bg-gold/20",
          )}
        >
          Continue board
        </Link>
        {summary.canOpenPlan ? (
          <Link
            href={summary.planHref}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-sm border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-white hover:bg-white/10"
          >
            View weekly plan
          </Link>
        ) : (
          <span className="inline-flex min-h-11 flex-1 items-center justify-center rounded-sm border border-white/10 bg-black/20 px-4 py-2 text-sm text-muted">
            Weekly plan unlocks after your board finishes building
          </span>
        )}
        <button
          type="button"
          onClick={onStartNew}
          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-sm border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-white hover:bg-white/10"
        >
          Start new board
        </button>
      </div>
    </GlassPanel>
  );
}

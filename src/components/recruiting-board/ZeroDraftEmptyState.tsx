"use client";

import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import type { ZeroDraftEmptyStateModel } from "@/lib/recruiting-board/zero-draft-empty-state";

export function ZeroDraftEmptyState({
  sessionId,
  model,
}: {
  sessionId: string;
  model: ZeroDraftEmptyStateModel;
}) {
  const sessionQ = `?session=${encodeURIComponent(sessionId)}`;
  const boardHref = `/dashboard/recruiting-board/board${sessionQ}`;
  const planHref = `/dashboard/recruiting-board/plan${sessionQ}`;

  return (
    <div className="space-y-6" data-empty-state="zero-drafts">
      <GlassPanel className="space-y-4">
        <h2 className="font-display text-xl text-white md:text-2xl" data-testid="outreach-empty-export">
          {model.headline}
        </h2>
        <p className="text-sm leading-relaxed text-white/90">{model.body}</p>

        <dl className="grid gap-2 text-sm text-white/85 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">Board status</dt>
            <dd>Completed successfully</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">Best targets</dt>
            <dd>{model.counts.bestTargetCount}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">Outreach drafts</dt>
            <dd>{model.counts.draftCount}</dd>
          </div>
          {model.counts.staffDirectoryCount > 0 ? (
            <div>
              <dt className="text-xs uppercase tracking-wider text-muted">
                Official staff directories
              </dt>
              <dd>{model.counts.staffDirectoryCount}</dd>
            </div>
          ) : null}
          {model.counts.questionnaireCount > 0 ? (
            <div>
              <dt className="text-xs uppercase tracking-wider text-muted">
                Official questionnaires
              </dt>
              <dd>{model.counts.questionnaireCount}</dd>
            </div>
          ) : null}
          {model.counts.enrichmentPendingCount > 0 ? (
            <div>
              <dt className="text-xs uppercase tracking-wider text-muted">
                Awaiting contact enrichment
              </dt>
              <dd>{model.counts.enrichmentPendingCount}</dd>
            </div>
          ) : null}
        </dl>

        <ul className="space-y-1.5 text-sm text-amber-50/95">
          {model.safetyLines.map((line) => (
            <li key={line}>· {line}</li>
          ))}
        </ul>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Link
            href={boardHref}
            className="focus-ring inline-flex min-h-11 items-center justify-center rounded-sm border border-gold/40 bg-gold/15 px-4 py-2 text-sm font-medium text-gold"
          >
            Return to your recruiting board
          </Link>
          <Link
            href={planHref}
            className="focus-ring inline-flex min-h-11 items-center justify-center rounded-sm border border-white/20 bg-white/5 px-4 py-2 text-sm text-white"
          >
            View your weekly plan
          </Link>
          {model.showQuestionnaireCta ? (
            <Link
              href={boardHref}
              className="focus-ring inline-flex min-h-11 items-center justify-center rounded-sm border border-white/20 bg-white/5 px-4 py-2 text-sm text-white"
            >
              View official questionnaires
            </Link>
          ) : null}
          {model.showStaffDirectoryCta ? (
            <Link
              href={boardHref}
              className="focus-ring inline-flex min-h-11 items-center justify-center rounded-sm border border-white/20 bg-white/5 px-4 py-2 text-sm text-white"
            >
              Review official staff directories
            </Link>
          ) : null}
        </div>
      </GlassPanel>

      {model.targetActions.length > 0 ? (
        <GlassPanel className="space-y-3">
          <h3 className="font-display text-lg text-white">Safe next actions</h3>
          <p className="text-sm text-muted">
            Up to five Best targets with verified official destinations when available.
          </p>
          <ul className="divide-y divide-white/10">
            {model.targetActions.map((item) => (
              <li
                key={`${item.organizationName}-${item.actionLabel}`}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <p className="break-words font-medium text-white">{item.organizationName}</p>
                  <p className="text-xs text-muted">
                    {item.levelLabel} · {item.stateLabel}
                  </p>
                  <p className="text-sm text-white/85">{item.actionLabel}</p>
                </div>
                {item.destinationUrl ? (
                  <a
                    href={item.destinationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="focus-ring shrink-0 text-sm text-electric underline"
                  >
                    Open official destination
                  </a>
                ) : (
                  <span className="shrink-0 text-sm text-muted">No draft destination yet</span>
                )}
              </li>
            ))}
          </ul>
        </GlassPanel>
      ) : null}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useMemo } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { buildFitMapHubView } from "@/lib/fitmap/experience/build-hub";
import {
  FITMAP_EMPTY_BOARD_COPY,
  FITMAP_FAILED_BOARD_COPY,
  FITMAP_NO_SESSION_COPY,
} from "@/lib/fitmap/copy";
import { RECRUITING_BOARD_START_PATH } from "@/lib/athlete-houze/athlete-nav";
import { useFitMapExperience } from "./useFitMapExperience";
import { RecruitingFitMapShell } from "./RecruitingFitMapShell";

function AlertList({
  title,
  items,
}: {
  title: string;
  items: Array<{ id: string; title: string; detail: string; href: string }>;
}) {
  return (
    <GlassPanel className="space-y-3">
      <h2 className="font-display text-lg text-white">{title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-muted">Nothing stored here yet.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={item.href}
                prefetch={false}
                className="block min-h-11 rounded-sm border border-white/10 px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60"
              >
                <p className="text-sm text-white">{item.title}</p>
                <p className="text-xs text-muted">{item.detail}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </GlassPanel>
  );
}

export function RecruitingFitMapHub() {
  const exp = useFitMapExperience();
  const hub = useMemo(
    () =>
      buildFitMapHubView({
        sessionId: exp.sessionId,
        targets: exp.data?.package?.best25Targets,
        missingProof: exp.data?.package?.missingProof,
        decisions: exp.decisions,
        evaluations: exp.evaluations,
        familyWorkspaces: exp.families,
        nextActionInput: {
          sessionId: exp.sessionId,
          status: exp.data?.status,
          package: exp.data?.package ?? null,
          verifications: exp.data?.verifications,
          targetStatuses: exp.data?.targetStatuses,
        },
      }),
    [exp],
  );

  return (
    <RecruitingFitMapShell sessionId={exp.sessionId}>
      {!exp.sessionId ? (
        <GlassPanel>
          <p className="text-sm text-muted">{FITMAP_NO_SESSION_COPY}</p>
          <Link
            href={RECRUITING_BOARD_START_PATH}
            className="mt-3 inline-flex min-h-11 items-center text-electric underline-offset-2 hover:underline"
          >
            Open Recruiting Board
          </Link>
        </GlassPanel>
      ) : exp.loading && !exp.data ? (
        <p className="text-sm text-muted" role="status" aria-live="polite">
          Loading your Recruiting FitMap home…
        </p>
      ) : exp.error && !exp.data ? (
        <GlassPanel>
          <div role="alert" aria-live="assertive">
            <p className="text-sm text-red-300">
              This Recruiting FitMap session is unavailable. Start a new board to
              continue.
            </p>
            <Link
              href={`${RECRUITING_BOARD_START_PATH}?new=1`}
              className="mt-3 inline-flex min-h-11 items-center text-electric underline-offset-2 hover:underline"
            >
              Start a new board
            </Link>
          </div>
        </GlassPanel>
      ) : exp.view.kind === "failed_board" ? (
        <GlassPanel>
          <div role="alert" aria-live="assertive">
            <p className="text-sm text-amber-200">{FITMAP_FAILED_BOARD_COPY}</p>
            <Link
              href={`${RECRUITING_BOARD_START_PATH}?new=1`}
              className="mt-3 inline-flex min-h-11 items-center text-electric underline-offset-2 hover:underline"
            >
              Start a new board
            </Link>
          </div>
        </GlassPanel>
      ) : exp.view.kind === "empty_board" ? (
        <GlassPanel>
          <p className="text-sm text-muted">{FITMAP_EMPTY_BOARD_COPY}</p>
        </GlassPanel>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <GlassPanel className="space-y-3 lg:col-span-2">
            <p className="font-hud text-xs uppercase tracking-[0.2em] text-electric">
              Next best action
            </p>
            <h2 className="font-display text-2xl text-white">{hub.nextAction.title}</h2>
            {exp.view.kind === "ready" ? (
              <p className="text-sm text-white">
                {exp.view.boardTargetCount} program{exp.view.boardTargetCount === 1 ? "" : "s"} on
                this board.
              </p>
            ) : null}
            <p className="text-sm text-muted">{hub.nextAction.whyItMatters}</p>
            <Link
              href={hub.nextAction.destinationRoute}
              prefetch={false}
              className="inline-flex min-h-11 items-center rounded-sm bg-electric/20 px-4 font-hud text-xs uppercase tracking-wider text-electric focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60"
            >
              {hub.nextAction.ctaLabel}
            </Link>
          </GlassPanel>
          <GlassPanel>
            <h2 className="font-display text-lg text-white">Shortlist changes</h2>
            {hub.shortlistChanges.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No keep / compare / drop labels yet.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm text-white">
                {hub.shortlistChanges.map((row) => (
                  <li key={row.targetId}>
                    {row.organizationName}: {row.decision.replaceAll("_", " ")}
                  </li>
                ))}
              </ul>
            )}
          </GlassPanel>
          <AlertList title="Coach / staff change alerts" items={hub.staffAlerts} />
          <AlertList title="Stale information to verify" items={hub.staleAlerts} />
          <AlertList title="Upcoming visit preparation" items={hub.visitPrep} />
          <AlertList title="Missing athlete proof" items={hub.missingProof} />
          <GlassPanel>
            <h2 className="font-display text-lg text-white">Family milestones</h2>
            <ul className="mt-2 space-y-2">
              {hub.milestones.map((item) => (
                <li key={item.id} className="text-sm text-white">
                  {item.complete ? "Done — " : "Open — "}
                  {item.label}
                </li>
              ))}
            </ul>
          </GlassPanel>
          {exp.view.kind === "ready" ? (
            <GlassPanel className="lg:col-span-2">
              <h2 className="font-display text-lg text-white">Open a program</h2>
              <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {hub.programLinks.map((item) => (
                  <li key={item.targetId}>
                    <Link
                      href={item.href}
                      prefetch={false}
                      className="block min-h-11 rounded-sm border border-white/10 px-3 py-2 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60"
                    >
                      {item.organizationName}
                    </Link>
                  </li>
                ))}
              </ul>
            </GlassPanel>
          ) : null}
        </div>
      )}
    </RecruitingFitMapShell>
  );
}

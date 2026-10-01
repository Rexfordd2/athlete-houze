"use client";

import Link from "next/link";
import { useMemo } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { buildFitMapHubView } from "@/lib/fitmap/experience/build-hub";
import { mergeFitMapMissingProof } from "@/lib/fitmap/experience/fitmap-proof-gaps";
import {
  FITMAP_EMPTY_BOARD_COPY,
  FITMAP_FAILED_BOARD_COPY,
  FITMAP_NO_SESSION_COPY,
} from "@/lib/fitmap/copy";
import { RECRUITING_BOARD_START_PATH } from "@/lib/athlete-houze/athlete-nav";
import {
  FITMAP_COLLEGES_PATH,
  FITMAP_COMPARE_PATH,
  FITMAP_SHORTLIST_PATH,
  withFitMapSession,
} from "@/lib/fitmap/experience/paths";
import { useFitMapExperience } from "./useFitMapExperience";
import { RecruitingFitMapShell } from "./RecruitingFitMapShell";

function Metric({
  label,
  value,
  tone = "text-white",
}: {
  label: string;
  value: number;
  tone?: string;
}) {
  return (
    <div className="rounded-lg border border-white/10 bg-black/20 px-3 py-3">
      <p className={"font-display text-2xl " + tone}>{value}</p>
      <p className="mt-1 font-hud text-[10px] uppercase tracking-[0.14em] text-white/45">
        {label}
      </p>
    </div>
  );
}

function AlertList({
  title,
  items,
  empty,
}: {
  title: string;
  items: Array<{ id: string; title: string; detail: string; href: string }>;
  empty: string;
}) {
  const preview = items.slice(0, 4);
  const remaining = items.slice(4);

  return (
    <GlassPanel className="flex h-full flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg text-white">{title}</h2>
        <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-white/55">
          {items.length}
        </span>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-white/45">{empty}</p>
      ) : (
        <>
          <ul className="space-y-2">
            {preview.map((item) => (
              <li key={item.id}>
                <Link
                  href={item.href}
                  prefetch={false}
                  className="block rounded-md border border-white/10 bg-black/15 px-3 py-2.5 transition hover:border-electric/25 hover:bg-electric/[0.06] focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60"
                >
                  <p className="text-sm font-medium text-white">{item.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-white/45">
                    {item.detail}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
          {remaining.length > 0 ? (
            <details className="group mt-auto border-t border-white/10 pt-2">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm text-electric focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60 [&::-webkit-details-marker]:hidden">
                Show {remaining.length} more
                <span className="transition group-open:rotate-45" aria-hidden="true">
                  +
                </span>
              </summary>
              <ul className="space-y-2 pt-2">
                {remaining.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      prefetch={false}
                      className="block rounded-md border border-white/10 px-3 py-2.5 text-sm text-white transition hover:border-electric/25"
                    >
                      {item.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </>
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
        missingProof: mergeFitMapMissingProof({
          stored: exp.data?.package?.missingProof,
          intake: exp.profileExtras?.intakeSnapshot,
          filmStatus: exp.profileExtras?.filmStatus,
          athleteId: exp.sessionId,
        }),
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

  const completedMilestones = hub.milestones.filter((item) => item.complete).length;

  return (
    <RecruitingFitMapShell sessionId={exp.sessionId}>
      {!exp.sessionId ? (
        <GlassPanel className="py-10 text-center">
          <p className="font-display text-xl text-white">Build your board first</p>
          <p className="mx-auto mt-2 max-w-xl text-sm text-white/55">{FITMAP_NO_SESSION_COPY}</p>
          <Link
            href={RECRUITING_BOARD_START_PATH}
            className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-electric px-4 font-hud text-xs font-bold uppercase tracking-wider text-carbon focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60"
          >
            Open Recruiting Board
          </Link>
        </GlassPanel>
      ) : exp.loading && !exp.data ? (
        <div className="grid gap-3 sm:grid-cols-2" role="status" aria-label="Loading FitMap">
          <div className="h-48 animate-pulse rounded-lg border border-white/10 bg-white/[0.035] sm:col-span-2" />
          <div className="h-32 animate-pulse rounded-lg border border-white/10 bg-white/[0.035]" />
          <div className="h-32 animate-pulse rounded-lg border border-white/10 bg-white/[0.035]" />
        </div>
      ) : exp.failure?.retryable && !exp.data ? (
        /*
         * A transient failure must not send the athlete to `?new=1`, which
         * would abandon a board they still have. Offer a retry instead.
         */
        <GlassPanel className="py-10 text-center">
          <div role="status" aria-live="polite">
            <p className="font-display text-xl text-white">
              Your FitMap could not load
            </p>
            <p className="mx-auto mt-2 max-w-lg text-sm text-amber-100">
              {exp.failure.message}
            </p>
            <p className="mx-auto mt-1 max-w-lg text-xs text-white/55">
              Your board and saved decisions are unchanged.
            </p>
            <button
              type="button"
              onClick={() => void exp.retry()}
              className="mt-5 inline-flex min-h-11 items-center rounded-lg border border-gold/40 bg-gold/10 px-4 font-hud text-xs uppercase tracking-wider text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Retry
            </button>
          </div>
        </GlassPanel>
      ) : exp.error && !exp.data ? (
        <GlassPanel className="py-10 text-center">
          <div role="alert" aria-live="assertive">
            <p className="font-display text-xl text-white">This FitMap is unavailable</p>
            <p className="mx-auto mt-2 max-w-lg text-sm text-red-200">
              {exp.failure?.message ??
                "This board could not be opened on this account."}
            </p>
            <Link
              href={RECRUITING_BOARD_START_PATH}
              className="mt-5 inline-flex min-h-11 items-center rounded-lg border border-electric/35 bg-electric/10 px-4 font-hud text-xs uppercase tracking-wider text-electric"
            >
              Open Recruiting Board
            </Link>
          </div>
        </GlassPanel>
      ) : exp.view.kind === "failed_board" ? (
        <GlassPanel className="py-10 text-center">
          <div role="alert" aria-live="assertive">
            <p className="font-display text-xl text-white">Your board needs a restart</p>
            <p className="mx-auto mt-2 max-w-xl text-sm text-amber-100">
              {FITMAP_FAILED_BOARD_COPY}
            </p>
            <Link
              href={RECRUITING_BOARD_START_PATH + "?new=1"}
              className="mt-5 inline-flex min-h-11 items-center rounded-lg border border-electric/35 bg-electric/10 px-4 font-hud text-xs uppercase tracking-wider text-electric"
            >
              Start a new board
            </Link>
          </div>
        </GlassPanel>
      ) : exp.view.kind === "empty_board" ? (
        <GlassPanel className="py-10 text-center">
          <p className="font-display text-xl text-white">No eligible programs yet</p>
          <p className="mx-auto mt-2 max-w-xl text-sm text-white/55">{FITMAP_EMPTY_BOARD_COPY}</p>
          <Link
            href={withFitMapSession(FITMAP_COLLEGES_PATH, exp.sessionId)}
            prefetch={false}
            className="mt-5 inline-flex min-h-11 items-center rounded-lg border border-electric/35 bg-electric/10 px-4 font-hud text-xs uppercase tracking-wider text-electric"
          >
            Explore all programs
          </Link>
        </GlassPanel>
      ) : (
        <div className="space-y-4">
          <section className="overflow-hidden rounded-lg border border-electric/25 bg-gradient-to-br from-electric/[0.12] via-white/[0.045] to-gold/[0.07] p-4 sm:p-6">
            <div className="grid gap-5 lg:grid-cols-[1fr_auto] lg:items-end">
              <div>
                <p className="font-hud text-xs uppercase tracking-[0.2em] text-electric">
                  Your next move
                </p>
                <h2 className="mt-1 max-w-3xl font-display text-2xl leading-tight text-white sm:text-3xl">
                  {hub.nextAction.title}
                </h2>
                {exp.view.kind === "ready" ? (
                  <p className="mt-2 text-sm text-white/65">
                    {exp.view.boardTargetCount} program
                    {exp.view.boardTargetCount === 1 ? "" : "s"} are ready for review.
                  </p>
                ) : null}
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/55">
                  {hub.nextAction.whyItMatters}
                </p>
              </div>
              <Link
                href={hub.nextAction.destinationRoute}
                prefetch={false}
                className="inline-flex min-h-12 items-center justify-center rounded-lg bg-electric px-5 font-hud text-sm font-bold uppercase tracking-[0.08em] text-carbon transition hover:bg-sky-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/70"
              >
                {hub.nextAction.ctaLabel}
              </Link>
            </div>
          </section>

          <section className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="FitMap summary">
            <Metric
              label="Board programs"
              value={exp.view.kind === "ready" ? exp.view.boardTargetCount : 0}
              tone="text-electric"
            />
            <Metric label="Decisions made" value={hub.shortlistChanges.length} tone="text-gold-light" />
            <Metric label="Sources to recheck" value={hub.staleAlerts.length} tone="text-amber-200" />
            <Metric label="Proof gaps" value={hub.missingProof.length} />
          </section>

          <section className="grid gap-3 md:grid-cols-3" aria-label="FitMap workflow">
            {[
              {
                step: "1",
                title: "Explore programs",
                detail: "Search the national program directory and save serious options.",
                href: FITMAP_COLLEGES_PATH,
              },
              {
                step: "2",
                title: "Sort your shortlist",
                detail: "Mark each target Keep, Compare, or Drop.",
                href: FITMAP_SHORTLIST_PATH,
              },
              {
                step: "3",
                title: "Compare the evidence",
                detail: "Review up to three programs without manufacturing a winner.",
                href: FITMAP_COMPARE_PATH,
              },
            ].map((item) => (
              <Link
                key={item.step}
                href={withFitMapSession(item.href, exp.sessionId)}
                prefetch={false}
                className="group rounded-lg border border-white/10 bg-white/[0.03] p-4 transition hover:border-electric/30 hover:bg-electric/[0.06] focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60"
              >
                <span className="grid h-8 w-8 place-items-center rounded-full border border-electric/30 bg-electric/10 font-hud text-xs text-electric">
                  {item.step}
                </span>
                <h3 className="mt-3 font-display text-lg text-white group-hover:text-electric">
                  {item.title}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-white/45">{item.detail}</p>
              </Link>
            ))}
          </section>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <AlertList
              title="Information to recheck"
              items={hub.staleAlerts}
              empty="No stale program information is flagged."
            />
            <AlertList
              title="Missing athlete proof"
              items={hub.missingProof}
              empty="No additional proof gaps are listed."
            />
            <AlertList
              title="Coach and staff changes"
              items={hub.staffAlerts}
              empty="No staff-change alerts are stored."
            />
            <AlertList
              title="Visit preparation"
              items={hub.visitPrep}
              empty="No visit-preparation actions are due."
            />

            <GlassPanel className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-lg text-white">Family milestones</h2>
                <span className="text-xs text-white/50">
                  {completedMilestones}/{hub.milestones.length}
                </span>
              </div>
              <ul className="space-y-2">
                {hub.milestones.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-3 rounded-md border border-white/10 bg-black/15 px-3 py-2.5"
                  >
                    <span
                      className={
                        "grid h-6 w-6 shrink-0 place-items-center rounded-full border text-xs " +
                        (item.complete
                          ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                          : "border-white/15 text-white/35")
                      }
                      aria-hidden="true"
                    >
                      {item.complete ? "✓" : "·"}
                    </span>
                    <span className={item.complete ? "text-sm text-white" : "text-sm text-white/55"}>
                      {item.label}
                    </span>
                  </li>
                ))}
              </ul>
            </GlassPanel>

            <GlassPanel className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-lg text-white">Current decisions</h2>
                <Link
                  href={withFitMapSession(FITMAP_SHORTLIST_PATH, exp.sessionId)}
                  prefetch={false}
                  className="text-sm text-electric underline-offset-4 hover:underline"
                >
                  Open shortlist
                </Link>
              </div>
              {hub.shortlistChanges.length === 0 ? (
                <p className="text-sm text-white/45">
                  No Keep, Compare, or Drop decisions have been saved.
                </p>
              ) : (
                <ul className="space-y-2">
                  {hub.shortlistChanges.slice(0, 6).map((row) => (
                    <li
                      key={row.targetId}
                      className="flex items-center justify-between gap-3 border-b border-white/10 pb-2 text-sm"
                    >
                      <span className="truncate text-white">{row.organizationName}</span>
                      <span className="shrink-0 rounded-full bg-gold/10 px-2 py-1 text-xs capitalize text-gold-light">
                        {row.decision.replaceAll("_", " ")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </GlassPanel>
          </div>

          {exp.view.kind === "ready" ? (
            <details className="group rounded-lg border border-white/10 bg-white/[0.025]">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60 [&::-webkit-details-marker]:hidden">
                <span>
                  <span className="block font-display text-lg text-white">Open a board program</span>
                  <span className="block text-xs text-white/45">
                    {hub.programLinks.length} program profiles
                  </span>
                </span>
                <span className="text-electric transition group-open:rotate-45" aria-hidden="true">
                  +
                </span>
              </summary>
              <ul className="grid grid-cols-1 gap-2 border-t border-white/10 p-3 sm:grid-cols-2 lg:grid-cols-3">
                {hub.programLinks.map((item) => (
                  <li key={item.targetId}>
                    <Link
                      href={item.href}
                      prefetch={false}
                      className="block min-h-11 rounded-md border border-white/10 bg-black/15 px-3 py-2.5 text-sm text-white transition hover:border-electric/30 hover:text-electric focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60"
                    >
                      {item.organizationName}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      )}
    </RecruitingFitMapShell>
  );
}

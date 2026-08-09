"use client";

import { useMemo, useState } from "react";
import { ProductChrome } from "@/components/athlete-houze/ProductChrome";
import { RecruitingIntakeForm } from "@/components/recruiting-board/RecruitingIntakeForm";
import { PublicPreviewResultView } from "@/components/recruiting-board/public/PublicPreviewResultView";
import { ManualBetaOnboardingCta } from "@/components/recruiting-board/public/ManualBetaOnboardingCta";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { GlowButton } from "@/components/ui/GlowButton";
import { useSessionAthlete } from "@/hooks/useSessionAthlete";
import { cn } from "@/lib/cn";
import {
  SESSION_PASSPORT_ONLY_LABEL,
  statusColorLabel,
  type SurfaceId,
} from "@/lib/session-athlete";
import { SurfaceStatePanel } from "./SurfaceState";

const SURFACES: { id: SurfaceId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "graph", label: "Athlete Graph" },
  { id: "passport", label: "Passport" },
  { id: "momentum", label: "Momentum" },
  { id: "autopilot", label: "Autopilot" },
  { id: "recruiting_board", label: "Recruiting Board" },
  { id: "parent_view", label: "Parent View" },
];

type Phase = "hub" | "intake";

function StatusBadge({
  color,
}: {
  color: "green" | "yellow" | "red" | null;
}) {
  if (!color) return null;
  const classes =
    color === "green"
      ? "border-emerald-500/40 text-emerald-200"
      : color === "yellow"
        ? "border-amber-500/40 text-amber-200"
        : "border-red-500/40 text-red-200";
  return (
    <span
      className={cn(
        "rounded-sm border px-2 py-1 font-hud text-[10px] uppercase tracking-wider",
        classes,
      )}
    >
      {statusColorLabel(color)}
    </span>
  );
}

export function CommandCenterPage() {
  const { snapshot, commitIntake, resetSession } = useSessionAthlete();
  const [surface, setSurface] = useState<SurfaceId>("overview");
  const [phase, setPhase] = useState<Phase>("hub");
  const [intakeError, setIntakeError] = useState<string | null>(null);

  const hasIntake = snapshot.intakeCompletionStatus === "complete";

  const headline = useMemo(() => {
    if (!hasIntake) return "Start a connected session";
    return `${snapshot.intake?.position} · Class of ${snapshot.intake?.gradYear}`;
  }, [hasIntake, snapshot.intake]);

  function startIntake() {
    setPhase("intake");
    setIntakeError(null);
    setSurface("overview");
  }

  function handleReset() {
    resetSession();
    setPhase("hub");
    setSurface("overview");
    setIntakeError(null);
  }

  async function submitIntake(payload: unknown) {
    setIntakeError(null);
    try {
      const body = payload as Record<string, unknown>;
      commitIntake(body);
      setPhase("hub");
      setSurface("recruiting_board");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not build session preview.";
      setIntakeError(message);
      throw err instanceof Error ? err : new Error(message);
    }
  }

  return (
    <ProductChrome>
      <div className="mx-auto max-w-6xl space-y-6 overflow-x-hidden px-4 py-24 sm:px-6">
        <header className="space-y-3">
          <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
            Athlete Houze · Session Command Center
          </p>
          <h1 className="font-display text-3xl text-white md:text-4xl">
            {headline}
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-muted md:text-base">
            Connected surfaces from one session-safe athlete context: Graph,
            Passport, Momentum, Autopilot, Recruiting Board, and Parent View.
            Answers stay in this browser tab only — refresh or close clears them.
          </p>
          <p className="text-xs text-muted">
            Private profile saving is unavailable. Automated outreach is disabled.
            No date of birth, medical data, transcripts, home address, or guardian
            contact is collected here.
          </p>
          <div className="flex flex-wrap gap-3">
            {!hasIntake || phase === "intake" ? null : (
              <>
                <GlowButton
                  type="button"
                  onClick={startIntake}
                  className="min-h-11 px-4 py-2 text-xs"
                >
                  Revise intake
                </GlowButton>
                <button
                  type="button"
                  onClick={handleReset}
                  className="min-h-11 rounded-sm border border-white/20 px-4 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                >
                  Reset experience
                </button>
              </>
            )}
            {!hasIntake && phase === "hub" ? (
              <GlowButton
                type="button"
                onClick={startIntake}
                className="min-h-11 px-4 py-2 text-xs"
              >
                Start session intake
              </GlowButton>
            ) : null}
          </div>
        </header>

        {phase === "intake" ? (
          <div className="mx-auto max-w-3xl space-y-6">
            <div className="space-y-2">
              <h2 className="font-display text-2xl text-white">
                Progressive recruiting intake
              </h2>
              <p className="text-sm text-muted">
                Same five-step intake as the Recruiting Board. Completing it
                updates every connected surface from one snapshot.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPhase("hub")}
              className="min-h-11 text-sm text-muted underline-offset-2 hover:text-gold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Back to Command Center
            </button>
            <RecruitingIntakeForm
              onBuilt={() => undefined}
              submitLabel="Build session preview"
              submittingLabel="Building session preview…"
              onBuildError={(message) => setIntakeError(message)}
              onSubmitOverride={submitIntake}
            />
            {intakeError ? (
              <GlassPanel className="space-y-2 border border-red-500/30 p-4">
                <p className="text-sm text-red-200">{intakeError}</p>
                <button
                  type="button"
                  onClick={startIntake}
                  className="min-h-11 text-sm text-gold underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                >
                  Retry intake
                </button>
              </GlassPanel>
            ) : null}
            <ManualBetaOnboardingCta context="command-center-intake" />
          </div>
        ) : (
          <>
            <div
              role="tablist"
              aria-label="Command Center surfaces"
              className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
            >
              {SURFACES.map((item) => {
                const selected = surface === item.id;
                return (
                  <button
                    key={item.id}
                    id={`session-surface-tab-${item.id}`}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-controls="session-surface-panel"
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setSurface(item.id)}
                    className={cn(
                      "min-h-11 shrink-0 rounded-sm border px-3 py-2 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
                      selected
                        ? "border-gold/40 bg-gold/10 text-gold"
                        : "border-white/10 bg-black/20 text-white hover:border-white/25",
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div
              id="session-surface-panel"
              role="tabpanel"
              aria-labelledby={`session-surface-tab-${surface}`}
            >
              {surface === "overview" ? (
                <OverviewSurface
                  snapshot={snapshot}
                  onStartIntake={startIntake}
                  onOpen={(id) => setSurface(id)}
                  onReset={handleReset}
                />
              ) : null}
              {surface === "graph" ? (
                <GraphSurface
                  snapshot={snapshot}
                  onStartIntake={startIntake}
                  onReset={handleReset}
                />
              ) : null}
              {surface === "passport" ? (
                <PassportSurface
                  snapshot={snapshot}
                  onStartIntake={startIntake}
                  onReset={handleReset}
                />
              ) : null}
              {surface === "momentum" ? (
                <MomentumSurface
                  snapshot={snapshot}
                  onStartIntake={startIntake}
                  onReset={handleReset}
                />
              ) : null}
              {surface === "autopilot" ? (
                <AutopilotSurface
                  snapshot={snapshot}
                  onStartIntake={startIntake}
                  onReset={handleReset}
                />
              ) : null}
              {surface === "recruiting_board" ? (
                <BoardSurface
                  snapshot={snapshot}
                  onStartIntake={startIntake}
                  onReset={handleReset}
                />
              ) : null}
              {surface === "parent_view" ? (
                <ParentSurface
                  snapshot={snapshot}
                  onStartIntake={startIntake}
                  onReset={handleReset}
                />
              ) : null}
            </div>
          </>
        )}
      </div>
    </ProductChrome>
  );
}

function OverviewSurface({
  snapshot,
  onStartIntake,
  onOpen,
  onReset,
}: {
  snapshot: ReturnType<typeof useSessionAthlete>["snapshot"];
  onStartIntake: () => void;
  onOpen: (id: SurfaceId) => void;
  onReset: () => void;
}) {
  return (
    <div className="space-y-4">
      <SurfaceStatePanel
        status={snapshot.surfaceStatus.overview}
        onStartIntake={
          snapshot.intakeCompletionStatus === "complete" ? undefined : onStartIntake
        }
        onReset={onReset}
      />
      <GlassPanel className="space-y-3 p-5">
        <h2 className="font-display text-xl text-white">Session overview</h2>
        <p className="text-sm text-muted">
          All surfaces read one immutable calculation snapshot. Revising intake
          regenerates Graph, Passport, Momentum, Autopilot, Board, and Parent View.
        </p>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">
              Intake status
            </dt>
            <dd className="text-white/90">{snapshot.intakeCompletionStatus}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">
              Last calculation
            </dt>
            <dd className="text-white/90">
              {snapshot.lastCalculationTime ?? "Information needed"}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">
              Public matches
            </dt>
            <dd className="text-white/90">
              {snapshot.matching
                ? `${snapshot.matching.totalMatches} scored · ${snapshot.matching.targets.length} displayed`
                : "Information needed"}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">
              Snapshot id
            </dt>
            <dd className="break-all text-white/90">{snapshot.snapshotId}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap gap-2">
          {SURFACES.filter((s) => s.id !== "overview").map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onOpen(s.id)}
              className="min-h-11 rounded-sm border border-white/15 px-3 py-2 text-sm text-white hover:border-gold/40 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Open {s.label}
            </button>
          ))}
          <a
            href="/portfolio-preview"
            className="inline-flex min-h-11 items-center rounded-sm border border-white/15 px-3 py-2 text-sm text-white hover:border-gold/40 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Open NILRoster Portfolio Preview
          </a>
          <a
            href="/founding-athlete"
            className="inline-flex min-h-11 items-center rounded-sm border border-white/15 px-3 py-2 text-sm text-white hover:border-gold/40 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Explore the Founding Athlete Pilot
          </a>
        </div>
      </GlassPanel>
      <ManualBetaOnboardingCta context="command-center-overview" />
    </div>
  );
}

function GraphSurface({
  snapshot,
  onStartIntake,
  onReset,
}: {
  snapshot: ReturnType<typeof useSessionAthlete>["snapshot"];
  onStartIntake: () => void;
  onReset: () => void;
}) {
  const { graph } = snapshot;
  return (
    <div className="space-y-4">
      <SurfaceStatePanel
        status={snapshot.surfaceStatus.graph}
        onStartIntake={
          snapshot.intakeCompletionStatus === "complete" ? undefined : onStartIntake
        }
        onReset={onReset}
      />
      <GlassPanel className="space-y-3 p-5">
        <h2 className="font-display text-xl text-white">Athlete Graph</h2>
        <p className="text-sm text-muted">
          Structured evidence view — session facts, public catalog facts, derived
          conclusions, demonstration fixtures, missing evidence, and unconnected
          sources.
        </p>
        <ul className="space-y-3">
          {graph.nodes.map((node) => (
            <li
              key={node.evidenceId}
              className="rounded-sm border border-white/10 bg-black/20 p-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-hud text-[10px] uppercase tracking-wider text-gold">
                    {node.evidenceId}
                  </p>
                  <p className="font-display text-base text-white">{node.label}</p>
                </div>
                <span className="rounded-sm border border-white/15 px-2 py-1 text-[10px] uppercase tracking-wider text-white/80">
                  {node.sourceType.replace(/_/g, " ")}
                </span>
              </div>
              <dl className="mt-2 grid gap-1 text-sm text-white/85">
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted">
                    Value / status
                  </dt>
                  <dd>{node.value}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted">
                    Source
                  </dt>
                  <dd className="break-words">{node.source}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted">
                    Freshness
                  </dt>
                  <dd>{node.freshnessOrCalculatedAt}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted">
                    Confidence
                  </dt>
                  <dd>{node.confidence.replace(/_/g, " ")}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted">
                    Surfaces
                  </dt>
                  <dd>{node.consumedBy.join(", ")}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
        <div className="space-y-2">
          <h3 className="font-display text-lg text-white">Unconnected sources</h3>
          {graph.unconnectedSources.map((src) => (
            <p key={src.id} className="text-sm text-muted">
              {src.label}: {src.status}
            </p>
          ))}
        </div>
      </GlassPanel>
    </div>
  );
}

function PassportSurface({
  snapshot,
  onStartIntake,
  onReset,
}: {
  snapshot: ReturnType<typeof useSessionAthlete>["snapshot"];
  onStartIntake: () => void;
  onReset: () => void;
}) {
  const { passport } = snapshot;
  return (
    <div className="space-y-4">
      <SurfaceStatePanel
        status={snapshot.surfaceStatus.passport}
        onStartIntake={
          snapshot.intakeCompletionStatus === "complete" ? undefined : onStartIntake
        }
        onReset={onReset}
      />
      <GlassPanel className="space-y-4 border border-gold/20 p-5">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          {SESSION_PASSPORT_ONLY_LABEL}
        </p>
        <h2 className="font-display text-xl text-white">Athlete Passport</h2>
        <p className="text-sm text-white/90">
          {passport.scoutingGradeSummary.meaning}
        </p>
        <div className="flex flex-wrap gap-2">
          {passport.scoutingGradeSummary.grade ? (
            <span className="rounded-sm border border-white/15 px-2 py-1 font-hud text-[10px] uppercase tracking-wider text-gold">
              Scouting grade {passport.scoutingGradeSummary.grade}
            </span>
          ) : null}
          <StatusBadge color={passport.scoutingGradeSummary.statusColor} />
        </div>
        {passport.sections.map((section) => (
          <section key={section.id} className="space-y-2 border-t border-white/10 pt-4">
            <h3 className="font-display text-lg text-white">{section.title}</h3>
            <p className="text-xs uppercase tracking-wider text-muted">
              {section.status.replace(/_/g, " ")}
            </p>
            <p className="text-sm text-white/90">{section.summary}</p>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
              {section.bullets.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
          </section>
        ))}
        <p className="text-xs text-muted">
          No downloadable athlete file is offered in this phase. Placeholder legal
          versions are not shown.
        </p>
      </GlassPanel>
    </div>
  );
}

function MomentumSurface({
  snapshot,
  onStartIntake,
  onReset,
}: {
  snapshot: ReturnType<typeof useSessionAthlete>["snapshot"];
  onStartIntake: () => void;
  onReset: () => void;
}) {
  const { momentum } = snapshot;
  return (
    <div className="space-y-4">
      <SurfaceStatePanel
        status={snapshot.surfaceStatus.momentum}
        onStartIntake={
          snapshot.intakeCompletionStatus === "complete" ? undefined : onStartIntake
        }
        onReset={onReset}
      />
      <GlassPanel className="space-y-4 p-5">
        <h2 className="font-display text-xl text-white">{momentum.label}</h2>
        <p className="text-sm text-muted">{momentum.overallMeaning}</p>
        <p className="text-sm text-white/90">
          Overall:{" "}
          {momentum.overallValue == null
            ? "Information needed"
            : `${momentum.overallValue} (${momentum.overallStatus})`}
        </p>
        <p className="text-xs text-muted">
          Calculated at {momentum.calculatedAt}. Demo dimensions are labeled.
        </p>
        {momentum.dimensions.map((dim) => (
          <section
            key={dim.id}
            className="space-y-2 rounded-sm border border-white/10 bg-black/20 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg text-white">{dim.label}</h3>
              {dim.isDemonstration ? (
                <span className="rounded-sm border border-amber-500/30 px-2 py-1 text-[10px] uppercase tracking-wider text-amber-200">
                  Demonstration calculation
                </span>
              ) : null}
            </div>
            <p className="text-sm text-white/90">
              Current value:{" "}
              {dim.currentValue == null ? "Information needed" : dim.currentValue}
            </p>
            <p className="text-sm text-muted">{dim.plainLanguageMeaning}</p>
            <p className="text-xs text-muted">
              Inputs: {dim.inputsUsed.join(", ") || "none"}
            </p>
            <p className="text-xs text-muted">
              Reason codes: {dim.reasonCodes.join(", ")}
            </p>
            <p className="text-xs text-muted">
              Missing:{" "}
              {dim.missingInputs.length
                ? dim.missingInputs.join(", ")
                : "none"}
            </p>
            <p className="text-xs text-muted">
              Action that could change it: {dim.actionThatCouldChangeIt}
            </p>
          </section>
        ))}
      </GlassPanel>
    </div>
  );
}

function AutopilotSurface({
  snapshot,
  onStartIntake,
  onReset,
}: {
  snapshot: ReturnType<typeof useSessionAthlete>["snapshot"];
  onStartIntake: () => void;
  onReset: () => void;
}) {
  const { autopilot } = snapshot;
  return (
    <div className="space-y-4">
      <SurfaceStatePanel
        status={snapshot.surfaceStatus.autopilot}
        onStartIntake={
          snapshot.intakeCompletionStatus === "complete" ? undefined : onStartIntake
        }
        onReset={onReset}
      />
      <GlassPanel className="space-y-4 p-5">
        <h2 className="font-display text-xl text-white">Autopilot plan</h2>
        <p className="text-sm text-muted">
          Next-action planner only. Performs external action:{" "}
          {String(autopilot.performsExternalAction)}.
        </p>
        {autopilot.notes.map((note) => (
          <p key={note} className="text-sm text-white/85">
            {note}
          </p>
        ))}
        <ul className="space-y-3">
          {autopilot.actions.map((action) => (
            <li
              key={action.id}
              className="space-y-2 rounded-sm border border-white/10 bg-black/20 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="font-display text-lg text-white">{action.action}</h3>
                <span className="rounded-sm border border-white/15 px-2 py-1 text-[10px] uppercase tracking-wider text-gold">
                  {action.priority} · {action.status}
                </span>
              </div>
              <p className="text-sm text-muted">{action.reason}</p>
              <p className="text-sm text-white/85">{action.explanation}</p>
              <dl className="grid gap-1 text-xs text-muted sm:grid-cols-2">
                <div>
                  <dt className="uppercase tracking-wider">Owner</dt>
                  <dd className="text-white/80">{action.owner}</dd>
                </div>
                <div>
                  <dt className="uppercase tracking-wider">Cadence</dt>
                  <dd className="text-white/80">{action.suggestedCadence}</dd>
                </div>
                <div>
                  <dt className="uppercase tracking-wider">Evidence</dt>
                  <dd className="break-all text-white/80">
                    {action.supportingEvidenceIds.join(", ") || "none"}
                  </dd>
                </div>
                <div>
                  <dt className="uppercase tracking-wider">Success</dt>
                  <dd className="text-white/80">{action.successCondition}</dd>
                </div>
                <div>
                  <dt className="uppercase tracking-wider">Confidence</dt>
                  <dd className="text-white/80">{action.confidence}</dd>
                </div>
                <div>
                  <dt className="uppercase tracking-wider">Human approval</dt>
                  <dd className="text-white/80">
                    {action.humanApprovalRequired ? "Required" : "Not required"}
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      </GlassPanel>
    </div>
  );
}

function BoardSurface({
  snapshot,
  onStartIntake,
  onReset,
}: {
  snapshot: ReturnType<typeof useSessionAthlete>["snapshot"];
  onStartIntake: () => void;
  onReset: () => void;
}) {
  if (!snapshot.matching) {
    return (
      <SurfaceStatePanel
        status={snapshot.surfaceStatus.recruiting_board}
        onStartIntake={onStartIntake}
        onReset={onReset}
      />
    );
  }

  return (
    <div className="space-y-4">
      <GlassPanel className="space-y-2 p-4">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Shared session snapshot
        </p>
        <p className="text-sm text-muted">
          This Board view uses the same session matching result as Graph, Passport,
          Momentum, Autopilot, and Parent View — not a separate athlete object.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onStartIntake}
            className="min-h-11 rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 text-sm text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Revise intake answers
          </button>
          <a
            href="/recruiting-board"
            className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 text-sm text-white hover:border-gold/40 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Open full Recruiting Board page
          </a>
        </div>
      </GlassPanel>
      <PublicPreviewResultView
        result={snapshot.matching}
        onReviseIntake={onStartIntake}
        onResetToBoard={onReset}
      />
      <ManualBetaOnboardingCta context="command-center-board" />
    </div>
  );
}

function ParentSurface({
  snapshot,
  onStartIntake,
  onReset,
}: {
  snapshot: ReturnType<typeof useSessionAthlete>["snapshot"];
  onStartIntake: () => void;
  onReset: () => void;
}) {
  const { parentView } = snapshot;
  const blocks: Array<{ title: string; lines: string[] }> = [
    { title: "What did my athlete enter?", lines: parentView.whatAthleteEntered },
    {
      title: "What does Athlete Houze actually know?",
      lines: parentView.whatAthleteHouzeKnows,
    },
    {
      title: "Which conclusions are derived?",
      lines: parentView.derivedConclusions,
    },
    { title: "Why do these schools appear?", lines: parentView.whySchoolsAppear },
    {
      title: "What information is still missing?",
      lines: parentView.informationStillMissing,
    },
    { title: "What should we do next?", lines: parentView.whatToDoNext },
    {
      title: "What is not being saved?",
      lines: parentView.whatIsNotBeingSaved,
    },
    {
      title: "What does Athlete Houze not guarantee?",
      lines: parentView.whatIsNotGuaranteed,
    },
  ];

  return (
    <div className="space-y-4">
      <SurfaceStatePanel
        status={snapshot.surfaceStatus.parent_view}
        onStartIntake={
          snapshot.intakeCompletionStatus === "complete" ? undefined : onStartIntake
        }
        onReset={onReset}
      />
      <GlassPanel className="space-y-4 p-5">
        <h2 className="font-display text-xl text-white">Parent View</h2>
        <p className="text-sm text-white/90">{parentView.sessionNotice}</p>
        <p className="text-sm text-white/90">{parentView.notScholarshipPrediction}</p>
        <p className="text-sm text-white/90">{parentView.privateSavingUnavailable}</p>
        {blocks.map((block) => (
          <section key={block.title} className="space-y-2 border-t border-white/10 pt-4">
            <h3 className="font-display text-lg text-white">{block.title}</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
              {block.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        ))}
        <div className="flex flex-wrap gap-3">
          <GlowButton
            type="button"
            onClick={onStartIntake}
            className="min-h-11 px-4 py-2 text-xs"
          >
            Revise intake with athlete
          </GlowButton>
          <a
            href="/portfolio-preview"
            className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 text-sm text-white hover:border-gold/40 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Preview NILRoster portfolio (session)
          </a>
          <a
            href="/founding-athlete"
            className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 text-sm text-white hover:border-gold/40 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Explore the Founding Athlete Pilot
          </a>
          <button
            type="button"
            onClick={onReset}
            className="min-h-11 rounded-sm border border-white/20 px-4 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Clear this session
          </button>
        </div>
      </GlassPanel>
    </div>
  );
}

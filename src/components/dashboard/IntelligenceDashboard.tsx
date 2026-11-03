import Link from "next/link";
import type {
  CapabilityLabel,
  ProjectedIntelligenceBundle,
  StakeholderRole,
} from "@/lib/intelligence-spine";
import type { IntelligenceTabId } from "@/lib/intelligence-spine/intelligence-tabs";
import { SurfaceTabLinks, type SurfaceTabLink } from "@/components/ui/SurfaceTabLinks";
import {
  AwaitingOthersList,
  NextStepCard,
} from "@/components/next-step/NextStepCard";
import type { AutopilotActionRow } from "@/lib/autopilot/create-actions-from-plan";
import type { NextStepModel } from "@/lib/next-step/types";
import { NilRosterConnectionCard } from "@/components/dashboard/NilRosterConnectionCard";
import { VantaConnectionCard } from "@/components/dashboard/VantaConnectionCard";
import { HydratedTimestamp } from "@/components/ui/HydratedTimestamp";
import { MESSAGE_STUDIO_PATH } from "@/lib/recruiting-board/message-studio/studio-href";

const ROLE_LABELS: Record<StakeholderRole, string> = {
  athlete: "Athlete",
  parent: "Parent / guardian",
  coach: "Coach / trainer",
  recruiter: "Recruiter / school",
  sponsor: "Sponsor / brand",
  administrator: "Administrator",
};

/** The scoring dimensions are stored as identifiers; these are their names. */
const MOMENTUM_DIMENSION_LABELS: Record<string, string> = {
  performance: "Performance",
  consistency: "Consistency",
  opportunity: "Opportunity",
  profile_brand: "Profile and brand",
  data_sufficiency: "Records on file",
};

const SURFACE_COPY: Record<
  ProjectedIntelligenceBundle["states"]["surface"],
  { title: string; body: string }
> = {
  empty: {
    title: "Empty",
    body: "No linked cross-app reports yet. Graph, Passport, Momentum, and Autopilot stay honest until verified evidence arrives.",
  },
  partial: {
    title: "Partial evidence",
    body: "One production source is still missing. Insufficient dimensions are not scored as zero.",
  },
  source_disconnected: {
    title: "Sources not connected",
    body: "Vanta and NILRoster are Not connected for this athlete. Session tools remain available separately.",
  },
  processing: {
    title: "Processing",
    body: "Evidence was accepted and projections are refreshing.",
  },
  ready: {
    title: "Ready",
    body: "Linked evidence is available for the authorized viewer.",
  },
  stale: {
    title: "Stale evidence",
    body: "At least one connected source has not delivered fresh linked evidence inside the freshness window.",
  },
  conflicting: {
    title: "Conflicting evidence",
    body: "Identity conflict or quarantined report detected. Operator mapping review is required before those events enter projections.",
  },
  permission_denied: {
    title: "Permission denied",
    body: "This viewer cannot access the requested athlete Intelligence.",
  },
  recoverable_error: {
    title: "Temporary problem",
    body: "Intelligence could not load. Recruiting Board and profile are unchanged — retry shortly.",
  },
  non_recoverable_error: {
    title: "Unavailable",
    body: "Intelligence cannot assemble for this athlete until configuration is repaired.",
  },
};

function CapabilityBadge({ status }: { status: CapabilityLabel }) {
  return (
    <span className="rounded-sm border border-white/15 px-2 py-0.5 font-hud text-[10px] uppercase tracking-[0.12em] text-muted">
      {status}
    </span>
  );
}

/**
 * The graph's `trend` splits an area's records in half and compares how many
 * fall in each half, so it measures how often records arrive, not whether the
 * athlete is getting better. Naming it "trending up" invited the wrong
 * reading, so it is described as what it actually counts.
 */
function recordFlowLabel(
  trend: ProjectedIntelligenceBundle["graph"]["nodes"][number]["trend"],
  evidenceCount: number,
): string {
  const total = `${evidenceCount} record${evidenceCount === 1 ? "" : "s"} on file`;
  switch (trend) {
    case "up":
      return `arriving more often lately · ${total}`;
    case "down":
      return `arriving less often lately · ${total}`;
    case "flat":
      return `arriving at a steady rate · ${total}`;
    default:
      return "not enough records to say";
  }
}

function SectionHeading({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
      {children}
    </h2>
  );
}

function FindingsTab({ bundle }: { bundle: ProjectedIntelligenceBundle }) {
  const brief = bundle.briefs[0];
  const missingProof = bundle.graph.nodes.filter(
    (node) => node.evidenceCount === 0,
  );
  const analysis = bundle.analysis;

  return (
    <div className="space-y-8">
      <section aria-labelledby="brief-heading" className="space-y-3">
        <SectionHeading id="brief-heading">What changed</SectionHeading>
        {brief ? (
          <div className="glass-hud space-y-3 rounded-sm border border-white/10 p-4 sm:p-6">
            <p className="text-sm text-white">
              <span className="text-muted">What changed:</span> {brief.whatChanged}
            </p>
            <p className="text-sm text-white">
              <span className="text-muted">Why it matters:</span> {brief.whyItMatters}
            </p>
            <div>
              <p className="text-xs uppercase tracking-[0.15em] text-muted">Next</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-white">
                {brief.nextActions.map((action) => (
                  <li key={action}>{action}</li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.15em] text-muted">
                Missing / uncertain
              </p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted">
                {brief.uncertainties.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <p className="text-xs text-muted">
              Generated <HydratedTimestamp instant={brief.generatedAt} style="dateTime" /> via{" "}
              {brief.generator}
              {bundle.projection.diagnosticsIncluded && bundle.ai.fallbackReason
                ? ` (AI unavailable — deterministic fallback: ${bundle.ai.fallbackReason})`
                : ""}
            </p>
            <p className="text-xs text-muted">{brief.disclaimer}</p>
          </div>
        ) : (
          <p className="text-sm text-muted">
            No finding has been generated for your view yet. Findings appear once
            linked evidence arrives — nothing is inferred without it.
          </p>
        )}
      </section>

      {analysis ? (
        <section aria-labelledby="cross-source-heading" className="space-y-6">
          <SectionHeading id="cross-source-heading">
            Cross-source Intelligence
          </SectionHeading>
          <p className="text-sm text-muted">
            Data adequacy: {analysis.dataAdequacy.replaceAll("_", " ")}. Stale or
            missing sources are named as gaps — they are never scored as poor
            metrics.
          </p>
          {analysis.crossSystemInsights.length > 0 ? (
            <div className="space-y-3">
              <p className="text-xs uppercase tracking-[0.15em] text-muted">
                Relationships between sources
              </p>
              {analysis.crossSystemInsights.map((insight) => (
                <article
                  key={insight.id}
                  className="glass-hud space-y-2 rounded-sm border border-gold/25 p-4"
                >
                  <p className="text-sm text-white">{insight.title}</p>
                  <p className="text-sm text-white/80">{insight.body}</p>
                  <details>
                    <summary className="cursor-pointer text-xs text-gold">
                      Evidence ({insight.evidence.length}) ·{" "}
                      {insight.sources.join(", ")} · confidence{" "}
                      {Math.round(insight.confidence * 100)}%
                    </summary>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted">
                      {insight.evidence.map((item) => (
                        <li key={`${insight.id}-${item.eventId}`}>
                          {item.source} · {item.signalType} · {item.summary} ·{" "}
                          {item.timestamp ? (
                            <HydratedTimestamp instant={item.timestamp} style="date" />
                          ) : (
                            "no timestamp"
                          )}
                        </li>
                      ))}
                    </ul>
                  </details>
                </article>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">
              No cross-source relationship fired. That requires current evidence
              from more than one linked source — it is not inferred from a
              single summary.
            </p>
          )}
          {analysis.opportunities.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-[0.15em] text-muted">
                Opportunities
              </p>
              {analysis.opportunities.map((insight) => (
                <p key={insight.id} className="text-sm text-white">
                  {insight.title}: {insight.body}
                </p>
              ))}
            </div>
          ) : null}
          {analysis.risks.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-[0.15em] text-muted">
                Risks / gaps
              </p>
              {analysis.risks.map((insight) => (
                <p key={insight.id} className="text-sm text-amber-100">
                  {insight.title}: {insight.body}
                </p>
              ))}
            </div>
          ) : null}
          {analysis.priorities.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-[0.15em] text-muted">
                Priorities
              </p>
              <ol className="list-decimal space-y-1 pl-5 text-sm text-white">
                {analysis.priorities.map((insight) => (
                  <li key={insight.id}>{insight.title}</li>
                ))}
              </ol>
            </div>
          ) : null}
        </section>
      ) : null}

      {/*
        The action belongs directly under the finding it comes from. What is
        still missing is real, but it is background for the reader, so it sits
        behind a disclosure rather than between the finding and the thing to do
        about it.
      */}
      <section aria-labelledby="autopilot-heading" className="space-y-3">
        <SectionHeading id="autopilot-heading">Suggested actions</SectionHeading>
        <ul className="space-y-3">
          {bundle.autopilot.actions.map((action) => (
            <li
              key={action.id}
              className="glass-hud rounded-sm border border-white/10 p-4"
            >
              <p className="text-sm text-white">{action.action}</p>
                  <p className="mt-1 text-xs text-muted">{action.reason}</p>
                  {bundle.analysis?.nextBestActions
                    .find((nba) => `intel:${nba.id}` === action.id)
                    ?.evidence.length ? (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs text-gold">
                        Why this action
                      </summary>
                      <ul className="mt-1 list-disc pl-5 text-xs text-muted">
                        {bundle.analysis.nextBestActions
                          .find((nba) => `intel:${nba.id}` === action.id)!
                          .evidence.map((item) => (
                            <li key={item.eventId}>
                              {item.source}: {item.summary}
                            </li>
                          ))}
                      </ul>
                    </details>
                  ) : null}
              <p className="mt-2 text-xs text-muted">
                Owner {action.owner} · {action.priority} ·{" "}
                {action.recommendedCadence}
                {action.humanApprovalRequired ? " · human review required" : ""}
              </p>
            </li>
          ))}
        </ul>
        {bundle.autopilot.actions.length === 0 ? (
          <p className="text-sm text-muted">No suggested actions right now.</p>
        ) : null}
        <p className="text-xs text-muted">
          Work these in{" "}
          <Link href="/dashboard/autopilot" className="text-gold underline">
            AI Autopilot
          </Link>
          , where each step can be approved and tracked.
        </p>
        {bundle.autopilot.notes.map((note) => (
          <p key={note} className="text-xs text-muted">
            {note}
          </p>
        ))}
      </section>

      <details className="border-t border-white/10 pt-4">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-hud text-xs uppercase tracking-[0.2em] text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60">
          Missing proof ({missingProof.length})
        </summary>
        {missingProof.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            Every readable evidence area has at least one record.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {missingProof.map((node) => (
              <li
                key={node.id}
                className="rounded-sm border border-amber-300/25 bg-amber-300/[0.06] px-4 py-3 text-sm text-amber-100"
              >
                {node.label} — no evidence on file
              </li>
            ))}
          </ul>
        )}
      </details>
    </div>
  );
}

function EvidenceTab({
  bundle,
  canWrite = false,
}: {
  bundle: ProjectedIntelligenceBundle;
  canWrite?: boolean;
}) {
  const showSourceConnections =
    bundle.projection.viewerRole === "athlete" ||
    bundle.projection.viewerRole === "parent" ||
    bundle.projection.viewerRole === "administrator";
  return (
    <div className="space-y-8">
      {showSourceConnections && bundle.nilRosterConnection ? (
        <NilRosterConnectionCard
          athleteId={bundle.athleteId}
          canManage={canWrite}
          initial={bundle.nilRosterConnection}
        />
      ) : null}
      {showSourceConnections ? (
        <VantaConnectionCard athleteId={bundle.athleteId} canManage={canWrite} />
      ) : null}
      <section aria-labelledby="graph-heading" className="space-y-3">
        <SectionHeading id="graph-heading">Evidence areas</SectionHeading>
        <ul className="grid gap-3 sm:grid-cols-2">
          {bundle.graph.nodes.map((node) => (
            <li key={node.id} className="rounded-sm border border-white/10 bg-black/20 p-4">
              <p className="text-sm text-white">{node.label}</p>
              <p className="mt-1 text-xs text-muted">
                {node.currentState} · {recordFlowLabel(node.trend, node.evidenceCount)}
              </p>
              <p className="mt-1 text-xs text-muted">
                Sources: {node.sourceApps.join(", ") || "none"} · completeness{" "}
                {Math.round(node.dataCompleteness * 100)}%
                {node.confidence != null
                  ? ` · confidence ${Math.round(node.confidence * 100)}%`
                  : " · confidence unknown"}
              </p>
              {node.lastUpdatedAt ? (
                <p className="mt-1 text-xs text-muted">
                  Last updated <HydratedTimestamp instant={node.lastUpdatedAt} style="date" />
                </p>
              ) : null}
            </li>
          ))}
        </ul>
        {bundle.projection.withheldGraphNodeCount > 0 ? (
          <p className="text-xs text-muted">
            {bundle.projection.withheldGraphNodeCount} evidence area
            {bundle.projection.withheldGraphNodeCount === 1 ? "" : "s"} are outside
            your access as {ROLE_LABELS[bundle.projection.viewerRole]} and are not
            shown.
          </p>
        ) : null}
        <p className="text-xs text-muted">
          Evidence shows provenance and freshness. It does not imply causation,
          scholarship probability, medical evaluation, or guaranteed outcomes.
        </p>
      </section>

      <section aria-labelledby="passport-heading" className="space-y-3">
        <SectionHeading id="passport-heading">
          Passport fields ({ROLE_LABELS[bundle.projection.viewerRole]})
        </SectionHeading>
        <ul className="space-y-2">
          {bundle.passport.fields.map((field) => (
            <li
              key={field.key}
              className="rounded-sm border border-white/10 px-4 py-3 text-sm"
            >
              <span className="text-white">{field.label}</span>
              {field.restricted ? (
                <span className="ml-2 text-muted">
                  — {field.reason === "unauthorized" ? "not authorized" : "missing"}
                </span>
              ) : (
                <span className="ml-2 text-muted">
                  — {String(field.value)}{" "}
                  <span className="text-xs">({field.sourceApp})</span>
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="reports-heading" className="space-y-3">
        <SectionHeading id="reports-heading">Source records</SectionHeading>
        {bundle.reports.length === 0 ? (
          <p className="text-sm text-muted">No readable source records yet.</p>
        ) : (
          <ul className="space-y-2">
            {bundle.reports.slice(0, 25).map((report) => (
              <li
                key={report.eventId}
                data-source-record={report.eventId}
                data-source-record-app={report.sourceApp}
                data-source-record-occurred-at={report.occurredAt}
                className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/10 pb-2 text-sm"
              >
                <span className="text-white">{report.eventType}</span>
                <span className="text-xs text-muted">
                  {report.sourceApp} ·{" "}
                  <HydratedTimestamp instant={report.occurredAt} style="date" />
                </span>
              </li>
            ))}
          </ul>
        )}
        {bundle.projection.withheldReportCount > 0 ? (
          <p className="text-xs text-muted">
            {bundle.projection.withheldReportCount} record
            {bundle.projection.withheldReportCount === 1 ? "" : "s"} are outside your
            access and are not listed.
          </p>
        ) : null}
      </section>
    </div>
  );
}

function TrendsTab({ bundle }: { bundle: ProjectedIntelligenceBundle }) {
  const overall = bundle.momentum.overall;

  return (
    <div className="space-y-8">
      <section aria-labelledby="momentum-heading" className="space-y-3">
        <SectionHeading id="momentum-heading">Momentum</SectionHeading>
        <div className="glass-hud rounded-sm border border-white/10 p-4 sm:p-6">
          {overall.status === "scored" ? (
            <p className="font-display text-4xl text-white">
              {overall.score}
              <span className="ml-1 font-hud text-base text-muted">/100</span>
            </p>
          ) : (
            <p className="font-display text-2xl text-muted">Insufficient data</p>
          )}
          <p className="mt-2 text-sm text-muted">{overall.explanation}</p>
          <p className="mt-3 text-xs text-muted">
            Scored from records inside the last{" "}
            {bundle.momentum.config.freshnessDays} days.
          </p>
          <ul className="mt-4 space-y-2">
            {Object.entries(bundle.momentum.dimensions).map(([key, dim]) => (
              <li key={key} className="text-sm text-muted">
                <span className="text-white">
                  {MOMENTUM_DIMENSION_LABELS[key] ?? key.replaceAll("_", " ")}
                </span>
                {dim.status === "scored" ? (
                  <>
                    {" "}
                    — {dim.score}/100
                    {dim.drivers[0] ? ` (${dim.drivers[0].label})` : ""}
                  </>
                ) : (
                  <> — insufficient ({dim.missing.join("; ")})</>
                )}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="direction-heading" className="space-y-3">
        <SectionHeading id="direction-heading">
          How often records are arriving
        </SectionHeading>
        <ul className="space-y-2">
          {bundle.graph.nodes.map((node) => (
            <li
              key={node.id}
              className="flex flex-wrap items-baseline justify-between gap-2 rounded-sm border border-white/10 px-4 py-3 text-sm"
            >
              <span className="text-white">{node.label}</span>
              <span className="text-xs text-muted">
                {recordFlowLabel(node.trend, node.evidenceCount)}
                {node.lastUpdatedAt ? (
                  <>
                    {" · newest "}
                    <HydratedTimestamp instant={node.lastUpdatedAt} style="date" />
                  </>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">
          This compares the first and second half of each area&apos;s own record
          history. It counts records, so it says nothing about whether the
          athlete is improving.
        </p>
      </section>

      {bundle.projection.diagnosticsIncluded ? (
        <section aria-labelledby="sync-heading" className="space-y-3">
          <SectionHeading id="sync-heading">
            Operator detail: source connectivity
          </SectionHeading>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {bundle.connectivity.map((source) => (
              <li
                key={source.sourceApp}
                className="glass-hud rounded-sm border border-white/10 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-hud text-xs uppercase tracking-[0.15em] text-white">
                    {source.label}
                  </p>
                  <CapabilityBadge status={source.status} />
                </div>
                <p className="mt-2 text-sm text-muted">
                  {source.reportCount} linked report
                  {source.reportCount === 1 ? "" : "s"}
                  {source.lastSuccessAt ? (
                    <>
                      {" · last "}
                      <HydratedTimestamp instant={source.lastSuccessAt} style="dateTime" />
                    </>
                  ) : null}
                </p>
                <p className="mt-1 text-xs text-muted">{source.reason}</p>
                {source.stale && source.reportCount > 0 ? (
                  <p className="mt-1 text-xs text-amber-200">Stale (&gt;14d)</p>
                ) : null}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">
            Computation last succeeded{" "}
            <HydratedTimestamp
              instant={bundle.computation.lastSuccessfulAt}
              style="dateTime"
            />
            . Manual
            remains: operator identity mapping, guardian-assurance activation, and
            any live sender credentials outside this app.
          </p>
        </section>
      ) : null}
    </div>
  );
}

export function IntelligenceDashboard({
  bundle,
  tabs,
  activeTab,
  nextStep = null,
  nextStepAction = null,
  canWrite = false,
  canReview = false,
}: {
  bundle: ProjectedIntelligenceBundle;
  tabs: readonly SurfaceTabLink[];
  activeTab: IntelligenceTabId;
  nextStep?: NextStepModel | null;
  nextStepAction?: AutopilotActionRow | null;
  canWrite?: boolean;
  canReview?: boolean;
}) {
  const surface = SURFACE_COPY[bundle.states.surface];
  const lastUpdated = bundle.reports[0]?.occurredAt ?? null;

  return (
    <div className="space-y-6 overflow-x-hidden">
      <header className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          Athlete Intelligence
        </p>
        <h1 className="font-display text-2xl text-white sm:text-3xl">
          {bundle.displayName}
        </h1>
        <p className="max-w-2xl text-sm text-muted">
          Current state, what changed, how sources relate, and what to do next —
          derived only from accepted evidence you are authorized to read.
        </p>
        <Link
          href={MESSAGE_STUDIO_PATH}
          prefetch={false}
          className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Open Message Studio
        </Link>
      </header>

      {nextStep?.step ? (
        <NextStepCard
          step={nextStep.step}
          action={nextStepAction}
          canWrite={canWrite}
          developmentHistory={nextStep.developmentHistory}
          canReview={canReview}
        />
      ) : null}
      {nextStep ? <AwaitingOthersList items={nextStep.awaiting} /> : null}

      <div
        role="status"
        aria-live="polite"
        className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
      >
        <span className="font-hud uppercase tracking-[0.16em] text-gold">
          {surface.title}
        </span>
        <CapabilityBadge
          status={
            bundle.states.ready
              ? "Available now"
              : bundle.states.sourceDisconnected
                ? "Not connected"
                : "Human guided"
          }
        />
        <span className="text-muted">
          Evidence last updated{" "}
          {lastUpdated ? (
            <HydratedTimestamp instant={lastUpdated} style="date" />
          ) : (
            "never"
          )}
        </span>
        <span className="text-muted">
          Your view: {ROLE_LABELS[bundle.projection.viewerRole]}
        </span>
      </div>
      <p className="max-w-3xl text-sm text-muted">{surface.body}</p>

      <SurfaceTabLinks
        label="Intelligence sections"
        tabs={tabs}
        activeId={activeTab}
        hrefFor={(id) => `/dashboard/intelligence?tab=${id}`}
      />

      {activeTab === "evidence" ? (
        <EvidenceTab bundle={bundle} canWrite={canWrite} />
      ) : activeTab === "trends" ? (
        <TrendsTab bundle={bundle} />
      ) : (
        <FindingsTab bundle={bundle} />
      )}
    </div>
  );
}

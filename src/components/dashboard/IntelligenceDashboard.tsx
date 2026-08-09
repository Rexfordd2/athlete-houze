import Link from "next/link";
import type {
  CapabilityLabel,
  IntelligenceBundle,
  StakeholderRole,
} from "@/lib/intelligence-spine";
import { STAKEHOLDER_ROLES } from "@/lib/intelligence-spine";

const ROLE_LABELS: Record<StakeholderRole, string> = {
  athlete: "Athlete",
  parent: "Parent / guardian",
  coach: "Coach / trainer",
  recruiter: "Recruiter / school",
  sponsor: "Sponsor / brand",
  administrator: "Administrator",
};

const SURFACE_COPY: Record<
  IntelligenceBundle["states"]["surface"],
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

export function IntelligenceDashboard({
  bundle,
  activeRole,
}: {
  bundle: IntelligenceBundle;
  activeRole: StakeholderRole;
}) {
  const brief = bundle.briefs[0];
  const overall = bundle.momentum.overall;
  const surface = SURFACE_COPY[bundle.states.surface];
  const lastUpdated =
    bundle.reports[0]?.occurredAt ?? bundle.computation.lastSuccessfulAt;

  return (
    <div className="space-y-8 overflow-x-hidden">
      <header className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          Athlete Intelligence
        </p>
        <h1 className="font-display text-3xl text-white sm:text-4xl">
          {bundle.displayName}
        </h1>
        <p className="max-w-2xl text-sm text-muted">
          What changed, why it matters, what evidence supports it, what is
          missing, and what the family should do next — derived only from
          accepted canonical evidence for the authorized viewer.
        </p>
      </header>

      <div
        role="status"
        aria-live="polite"
        className="glass-hud hud-bracket rounded-sm border border-white/10 p-4 sm:p-6"
      >
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
            {surface.title}
          </p>
          <CapabilityBadge
            status={
              bundle.states.ready
                ? "Available now"
                : bundle.states.sourceDisconnected
                  ? "Not connected"
                  : "Human guided"
            }
          />
        </div>
        <p className="mt-2 text-sm text-muted">{surface.body}</p>
        <p className="mt-2 text-xs text-muted">
          Evidence last updated{" "}
          {lastUpdated ? new Date(lastUpdated).toLocaleString() : "never"} ·
          computation {new Date(bundle.computation.lastSuccessfulAt).toLocaleString()}
        </p>
      </div>

      <section aria-labelledby="sync-heading" className="space-y-3">
        <h2
          id="sync-heading"
          className="font-hud text-xs uppercase tracking-[0.2em] text-gold"
        >
          Which sources are connected?
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {bundle.connectivity.map((s) => (
            <li
              key={s.sourceApp}
              className="glass-hud rounded-sm border border-white/10 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-hud text-xs uppercase tracking-[0.15em] text-white">
                  {s.label}
                </p>
                <CapabilityBadge status={s.status} />
              </div>
              <p className="mt-2 text-sm text-muted">
                {s.reportCount} linked report{s.reportCount === 1 ? "" : "s"}
                {s.lastSuccessAt
                  ? ` · last ${new Date(s.lastSuccessAt).toLocaleString()}`
                  : ""}
              </p>
              <p className="mt-1 text-xs text-muted">{s.reason}</p>
              {s.stale && s.reportCount > 0 ? (
                <p className="mt-1 text-xs text-amber-200">Stale (&gt;14d)</p>
              ) : null}
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">
          Manual remains: operator identity mapping, guardian-assurance
          activation, and any live sender credentials outside this app.
        </p>
      </section>

      <section aria-labelledby="role-heading" className="space-y-3">
        <h2
          id="role-heading"
          className="font-hud text-xs uppercase tracking-[0.2em] text-gold"
        >
          Stakeholder view
        </h2>
        <div
          className="flex flex-wrap gap-2"
          role="navigation"
          aria-label="Stakeholder roles"
        >
          {STAKEHOLDER_ROLES.map((role) => (
            <Link
              key={role}
              href={`/dashboard/intelligence?role=${role}`}
              className={`rounded-sm border px-3 py-2 font-hud text-[10px] uppercase tracking-[0.15em] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 ${
                role === activeRole
                  ? "border-gold/50 bg-gold/10 text-gold"
                  : "border-white/10 text-muted hover:border-white/25"
              }`}
            >
              {ROLE_LABELS[role]}
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="momentum-heading" className="space-y-3">
        <h2
          id="momentum-heading"
          className="font-hud text-xs uppercase tracking-[0.2em] text-gold"
        >
          Momentum
        </h2>
        <div className="glass-hud rounded-sm border border-white/10 p-4 sm:p-6">
          {overall.status === "scored" ? (
            <p className="font-display text-4xl text-white">{overall.score}</p>
          ) : (
            <p className="font-display text-2xl text-muted">Insufficient data</p>
          )}
          <p className="mt-2 text-sm text-muted">{overall.explanation}</p>
          <ul className="mt-4 space-y-2">
            {Object.entries(bundle.momentum.dimensions).map(([key, dim]) => (
              <li key={key} className="text-sm text-muted">
                <span className="text-white">{key}</span>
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
          <p className="mt-3 text-xs text-muted">
            Evidence version {bundle.evidenceVersion} · deterministic and bounded
          </p>
        </div>
      </section>

      <section aria-labelledby="graph-heading" className="space-y-3">
        <h2
          id="graph-heading"
          className="font-hud text-xs uppercase tracking-[0.2em] text-gold"
        >
          Evidence Graph
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {bundle.graph.nodes.map((node) => (
            <li
              key={node.id}
              className="rounded-sm border border-white/10 bg-black/20 p-4"
            >
              <p className="text-sm text-white">{node.label}</p>
              <p className="mt-1 text-xs text-muted">
                {node.currentState} · {node.evidenceCount} evidence · trend{" "}
                {node.trend}
              </p>
              <p className="mt-1 text-xs text-muted">
                Sources: {node.sourceApps.join(", ") || "none"} · completeness{" "}
                {Math.round(node.dataCompleteness * 100)}%
                {node.confidence != null
                  ? ` · confidence ${Math.round(node.confidence * 100)}%`
                  : " · confidence unknown"}
              </p>
              {node.evidenceCount === 0 ? (
                <p className="mt-1 text-xs text-amber-200">Missing proof</p>
              ) : null}
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">
          Graph shows provenance and freshness. It does not imply causation,
          scholarship probability, medical evaluation, or guaranteed outcomes.
        </p>
      </section>

      <section aria-labelledby="passport-heading" className="space-y-3">
        <h2
          id="passport-heading"
          className="font-hud text-xs uppercase tracking-[0.2em] text-gold"
        >
          Athlete Passport ({ROLE_LABELS[activeRole]})
        </h2>
        <ul className="space-y-2">
          {bundle.passport.fields.map((field) => (
            <li
              key={field.key}
              className="rounded-sm border border-white/10 px-4 py-3 text-sm"
            >
              <span className="text-white">{field.label}</span>
              {field.restricted ? (
                <span className="ml-2 text-muted">
                  —{" "}
                  {field.reason === "unauthorized" ? "not authorized" : "missing"}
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
        <ul className="space-y-2">
          {bundle.passport.readinessIndicators.map((indicator) => (
            <li key={indicator.key} className="text-xs text-muted">
              {indicator.label}: {indicator.status}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="autopilot-heading" className="space-y-3">
        <h2
          id="autopilot-heading"
          className="font-hud text-xs uppercase tracking-[0.2em] text-gold"
        >
          Autopilot recommendations
        </h2>
        <ul className="space-y-3">
          {bundle.autopilot.actions.map((action) => (
            <li
              key={action.id}
              className="glass-hud rounded-sm border border-white/10 p-4"
            >
              <p className="text-sm text-white">{action.action}</p>
              <p className="mt-1 text-xs text-muted">{action.reason}</p>
              <p className="mt-2 text-xs text-muted">
                Evidence:{" "}
                {action.linkedEvidenceEventIds.join(", ") || "missing evidence"}
                {" · "}
                Owner {action.owner} · {action.priority} ·{" "}
                {action.recommendedCadence}
                {action.humanApprovalRequired
                  ? " · human review required"
                  : ""}
              </p>
            </li>
          ))}
        </ul>
        {bundle.autopilot.notes.map((note) => (
          <p key={note} className="text-xs text-muted">
            {note}
          </p>
        ))}
      </section>

      {brief ? (
        <section aria-labelledby="brief-heading" className="space-y-3">
          <h2
            id="brief-heading"
            className="font-hud text-xs uppercase tracking-[0.2em] text-gold"
          >
            What changed
          </h2>
          <div className="glass-hud rounded-sm border border-white/10 p-4 sm:p-6 space-y-3">
            <p className="text-sm text-white">
              <span className="text-muted">What changed:</span> {brief.whatChanged}
            </p>
            <p className="text-sm text-white">
              <span className="text-muted">Why it matters:</span>{" "}
              {brief.whyItMatters}
            </p>
            <p className="text-sm text-muted">
              Evidence: {brief.evidenceEventIds.join(", ") || "none"}
            </p>
            <div>
              <p className="text-xs uppercase tracking-[0.15em] text-muted">
                Next
              </p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-white">
                {brief.nextActions.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.15em] text-muted">
                Missing / uncertain
              </p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted">
                {brief.uncertainties.map((u) => (
                  <li key={u}>{u}</li>
                ))}
              </ul>
            </div>
            <p className="text-xs text-muted">
              Align with: {brief.alignWith.join(", ")} · generated{" "}
              {new Date(brief.generatedAt).toLocaleString()} via {brief.generator}
              {bundle.ai.fallbackReason
                ? ` (AI unavailable — deterministic fallback: ${bundle.ai.fallbackReason})`
                : ""}
            </p>
            <p className="text-xs text-muted">{brief.disclaimer}</p>
          </div>
        </section>
      ) : null}

      <p className="text-xs text-muted">
        <Link href="/dashboard" className="text-gold underline">
          Overview
        </Link>
        {" · "}
        <Link
          href="/dashboard/recruiting-board"
          className="text-gold underline"
        >
          Recruiting Board
        </Link>
        {" · "}
        <Link href="/dashboard/passport" className="text-gold underline">
          Passport
        </Link>
      </p>
    </div>
  );
}

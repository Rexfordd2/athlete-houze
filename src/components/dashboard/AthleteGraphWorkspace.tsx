import Link from "next/link";
import { SurfaceTabLinks } from "@/components/ui/SurfaceTabLinks";
import { MomentumGauge } from "@/components/dashboard/MomentumGauge";
import { GraphIdentityForm } from "@/components/dashboard/GraphIdentityForm";
import { GraphMeasurementForm } from "@/components/dashboard/GraphMeasurementForm";
import type { MomentumScores } from "@/lib/athlete-graph/types";
import {
  ATHLETE_GRAPH_TABS,
  type AthleteGraphTabId,
} from "@/lib/athlete-graph/graph-tabs";
import type {
  GraphBarrierRow,
  GraphEvidenceRow,
  GraphIdentity,
  GraphSupportingEvidence,
  GraphTrendRow,
} from "@/lib/athlete-graph/load-graph-tab";
import type { GraphSourcesTab } from "@/lib/athlete-graph/load-graph-sources";
import {
  NO_AUTOMATIC_SYNC_COPY,
  buildExternalProductCards,
  isExternalProduct,
} from "@/lib/integrations/external-product-status";

const DOMAIN_LABELS: Record<string, string> = {
  physical_capacity: "Physical capacity",
  movement_quality: "Movement quality",
  game_processing: "Game processing",
  sport_skill_iq: "Skill & football IQ",
  recovery_availability: "Recovery & availability",
  mindset_behavior: "Mindset & behavior",
  academic_life_stability: "Academics & life stability",
  opportunity_identity: "Opportunity & identity",
};

const SOURCE_LABELS: Record<string, string> = {
  athlete_self: "Reported by athlete",
  guardian: "Reported by parent or guardian",
  coach: "Reported by coach",
  trainer: "Reported by trainer",
  operator: "Recorded by Athlete Houze",
  imported: "Imported from a connected source",
  system_derived: "Derived by Athlete Houze",
};

const VISIBILITY_LABELS: Record<string, string> = {
  athlete_private: "Private to athlete",
  athlete_and_guardian: "Athlete and guardian",
  support_team: "Support team",
  coach_relevant: "Coaches",
  share_safe_passport: "Share-safe",
  operator_only: "Operator only",
};

function domainLabel(domain: string | null): string {
  if (!domain) return "General";
  return DOMAIN_LABELS[domain] ?? domain.replaceAll("_", " ");
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString();
}

function Panel({
  title,
  children,
  headingId,
}: {
  title: string;
  headingId: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2
        id={headingId}
        className="font-hud text-xs uppercase tracking-[0.2em] text-gold"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

function Facts({ rows }: { rows: Array<{ label: string; value: string | null }> }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {rows.map((row) => (
        <div key={row.label}>
          <dt className="text-xs uppercase tracking-wider text-muted">{row.label}</dt>
          <dd className="mt-0.5 text-sm text-white">
            {row.value ? row.value : <span className="text-muted">Not recorded</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function ProfileTab({
  athleteId,
  identity,
  canEdit,
}: {
  athleteId: string;
  identity: GraphIdentity;
  canEdit: boolean;
}) {
  return (
    <div className="space-y-8">
      <Panel title="Saved identity" headingId="graph-identity">
        <Facts
          rows={[
            { label: "Name", value: identity.displayName },
            {
              label: "Class year",
              value: identity.gradYear ? String(identity.gradYear) : null,
            },
            { label: "Position", value: identity.positionCode },
            { label: "Home state", value: identity.homeState },
            {
              label: "Level",
              value: identity.classification?.replaceAll("_", " ") ?? null,
            },
            { label: "Sport", value: identity.primarySport },
          ]}
        />
        {/*
          Edited here rather than behind a link. Account settings hold Clerk
          sign-in controls, not these fields, so the old "change them in
          Settings" pointer was a dead end.
        */}
        {canEdit ? (
          <GraphIdentityForm
            identity={{
              athleteId,
              displayName: identity.displayName,
              gradYear: identity.gradYear,
              positionCode: identity.positionCode,
              homeState: identity.homeState,
              classification: identity.classification,
              primarySport: identity.primarySport,
            }}
          />
        ) : (
          <p className="text-xs text-muted">
            These are the fields your account was set up with. Only the athlete
            or their guardian can change them.
          </p>
        )}
      </Panel>

      <Panel title="Playing profile" headingId="graph-playing-profile">
        <Facts
          rows={[
            { label: "Archetype", value: identity.archetype },
            { label: "Brand lane", value: identity.brandLane },
            {
              label: "Strengths",
              value: identity.strengths.length ? identity.strengths.join(", ") : null,
            },
            {
              label: "Focus areas",
              value: identity.weaknesses.length ? identity.weaknesses.join(", ") : null,
            },
            { label: "Play style notes", value: identity.playStyleNotes },
            {
              label: "Goals",
              value: identity.goals.length ? identity.goals.join(", ") : null,
            },
          ]}
        />
        {identity.profileUpdatedAt ? (
          <p className="text-xs text-muted">
            Last updated {formatDate(identity.profileUpdatedAt)}
          </p>
        ) : (
          <p className="text-xs text-muted">
            No playing profile has been saved yet. Nothing here is inferred from a
            missing field.
          </p>
        )}
      </Panel>

      {canEdit ? (
        <Panel title="Add a measurement" headingId="graph-add-measurement">
          <GraphMeasurementForm athleteId={athleteId} />
        </Panel>
      ) : null}

      <Panel title="Target schools" headingId="graph-targets">
        {identity.targetSchoolNames.length === 0 ? (
          <p className="text-sm text-muted">
            No target schools are saved yet. Build a board on the{" "}
            <Link href="/dashboard/recruiting-board" className="text-gold underline">
              Recruiting Board
            </Link>
            .
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {identity.targetSchoolNames.map((name) => (
              <li
                key={name}
                className="rounded-sm border border-white/10 bg-black/20 px-3 py-1.5 text-sm text-white"
              >
                {name}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function SourcesTab({
  integrations,
  domains,
  lastUpdatedAt,
}: {
  integrations: GraphSourcesTab["integrations"];
  domains: GraphSourcesTab["domains"];
  lastUpdatedAt: string | null;
}) {
  const firstParty = integrations.filter((item) => !isExternalProduct(item.source));
  const externalProducts = buildExternalProductCards(integrations);

  return (
    <div className="space-y-8">
      <Panel title="Athlete Houze sources" headingId="graph-sources">
        <p className="text-sm text-muted">
          {lastUpdatedAt
            ? `Newest linked record ${formatDate(lastUpdatedAt)}.`
            : "No linked source records yet."}
        </p>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {firstParty.map((item) => (
            <li
              key={item.source}
              className="rounded-sm border border-white/10 bg-black/20 p-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm text-white">{item.product}</p>
                <p className="font-hud text-[10px] uppercase tracking-[0.12em] text-gold">
                  {item.currentStatus}
                </p>
              </div>
              <p className="mt-1 text-xs text-muted">
                {item.lifecycle.replaceAll("_", " ")}
                {item.lastSyncAt
                  ? ` · last sync ${formatDate(item.lastSyncAt)}`
                  : " · never synced"}
                {item.writeAccess ? " · Houze can write" : " · ingest only"}
              </p>
              <p className="mt-2 text-xs text-white/70">{item.reason}</p>
              {item.availableData.length > 0 ? (
                <p className="mt-2 text-xs text-muted">
                  Knows: {item.availableData.join(", ")}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Other athlete apps" headingId="graph-external-products">
        <p className="text-sm text-muted">
          These apps are separate from Athlete Houze. Each one shows whether it
          is connected for you — never assumed from what Athlete Houze supports.
        </p>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {externalProducts.map((card) => (
            <li
              key={card.source}
              data-external-product={card.source}
              data-external-status={card.status}
              className="rounded-sm border border-white/10 bg-black/20 p-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm text-white">{card.product}</p>
                <p
                  className={
                    card.status === "Connected"
                      ? "font-hud text-[10px] uppercase tracking-[0.12em] text-electric"
                      : "font-hud text-[10px] uppercase tracking-[0.12em] text-muted"
                  }
                >
                  {card.status}
                </p>
              </div>
              <dl className="mt-2 space-y-2 text-xs">
                <div>
                  <dt className="text-white">What this tool does</dt>
                  <dd className="text-muted">{card.whatItDoes}</dd>
                </div>
                <div>
                  <dt className="text-white">When Athlete Houze may ask you to use it</dt>
                  <dd className="text-muted">{card.whenAsked}</dd>
                </div>
              </dl>
              {card.noAutomaticSync ? (
                <p className="mt-2 text-xs text-white/70">{NO_AUTOMATIC_SYNC_COPY}</p>
              ) : card.lastSyncAt ? (
                <p className="mt-2 text-xs text-muted">
                  Last sync {formatDate(card.lastSyncAt)}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Athlete domains" headingId="graph-domains">
        <ul className="grid gap-3 sm:grid-cols-2">
          {domains.map((node) => (
            <li
              key={node.id}
              className="rounded-sm border border-white/10 px-4 py-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm text-white">{node.label}</p>
                <p className="text-xs text-muted">{domainLabel(node.domain)}</p>
              </div>
              <p className="mt-1 text-xs text-muted">
                {node.status} · {node.trend.replaceAll("_", " ")}
                {node.confidence != null
                  ? ` · confidence ${Math.round(node.confidence * 100)}%`
                  : " · confidence unknown"}
              </p>
              <p className="mt-1 text-xs text-muted">
                Source: {node.sources.join(", ") || "none"}
                {node.lastUpdatedAt
                  ? ` · ${formatDate(node.lastUpdatedAt)}`
                  : " · no timestamp"}
                {` · ${node.evidenceCount} record${node.evidenceCount === 1 ? "" : "s"}`}
              </p>
              <p className="mt-2 text-xs">
                <Link href="/dashboard/intelligence" className="text-gold underline">
                  Open Intelligence for what this means
                </Link>
              </p>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

function EvidenceTab({
  observations,
  supporting,
  observationsTruncated,
  supportingTruncated,
}: {
  observations: GraphEvidenceRow[];
  supporting: GraphSupportingEvidence[];
  observationsTruncated: boolean;
  supportingTruncated: boolean;
}) {
  return (
    <div className="space-y-8">
      <Panel title="Measurements on file" headingId="graph-measurements">
        {observations.length === 0 ? (
          <p className="text-sm text-muted">
            No measurements are recorded yet. Rows appear here with their date,
            unit, and who reported them as soon as one is saved.
          </p>
        ) : (
          <ul className="space-y-2">
            {observations.map((row) => (
              <li
                key={row.id}
                data-graph-measurement
                data-graph-measurement-label={row.attributeLabel}
                data-graph-measurement-value={row.value ?? ""}
                data-graph-measurement-unit={row.unit ?? ""}
                data-graph-measurement-source={row.source}
                data-graph-measurement-observed-at={row.observedAt}
                data-graph-measurement-visibility={row.visibility}
                className="rounded-sm border border-white/10 bg-black/20 p-4"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <p className="text-sm text-white">
                    {row.attributeLabel}
                    {row.value ? (
                      <span className="ml-2 text-gold">
                        {row.value}
                        {row.unit ? ` ${row.unit}` : ""}
                      </span>
                    ) : (
                      <span className="ml-2 text-muted">no value recorded</span>
                    )}
                  </p>
                  <p className="text-xs text-muted">{domainLabel(row.domain)}</p>
                </div>
                <p className="mt-1 text-xs text-muted">
                  Observed {formatDate(row.observedAt)} ·{" "}
                  {SOURCE_LABELS[row.source] ?? row.source}
                  {row.recordedByLabel ? ` (${row.recordedByLabel})` : ""}
                  {row.sourceSystem ? ` · via ${row.sourceSystem}` : ""}
                </p>
                <p className="mt-1 text-xs text-muted">
                  Visible to {VISIBILITY_LABELS[row.visibility] ?? row.visibility}
                  {row.confidenceScore != null
                    ? ` · confidence ${Math.round(row.confidenceScore * 100)}%`
                    : ""}
                  {row.reviewAt
                    ? ` · review due ${formatDate(row.reviewAt)}`
                    : " · no review scheduled"}
                </p>
                {row.notes ? (
                  <p className="mt-1 text-xs text-white/70">{row.notes}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {observationsTruncated ? (
          <p className="text-xs text-muted">
            Showing the most recent measurements. Older records stay stored and are
            not deleted.
          </p>
        ) : null}
      </Panel>

      <Panel title="Supporting evidence" headingId="graph-supporting">
        {supporting.length === 0 ? (
          <p className="text-sm text-muted">
            No supporting evidence records yet — film, transcripts, and verified
            documents appear here once attached.
          </p>
        ) : (
          <ul className="space-y-2">
            {supporting.map((row) => (
              <li
                key={row.id}
                className="rounded-sm border border-white/10 px-4 py-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <p className="text-sm text-white">{row.title}</p>
                  <p className="text-xs text-muted">
                    {row.kind.replaceAll("_", " ")} · {row.approvalStatus}
                  </p>
                </div>
                {row.summary ? (
                  <p className="mt-1 text-xs text-white/70">{row.summary}</p>
                ) : null}
                <p className="mt-1 text-xs text-muted">
                  Added {formatDate(row.createdAt)} · {domainLabel(row.domain)} ·
                  visible to {VISIBILITY_LABELS[row.visibility] ?? row.visibility}
                </p>
              </li>
            ))}
          </ul>
        )}
        {supportingTruncated ? (
          <p className="text-xs text-muted">
            Showing the most recent evidence records.
          </p>
        ) : null}
      </Panel>
    </div>
  );
}

function ProgressTab({
  momentum,
  trends,
  barriers,
}: {
  momentum: MomentumScores | null;
  trends: GraphTrendRow[];
  barriers: GraphBarrierRow[];
}) {
  return (
    <div className="space-y-8">
      <Panel title="Momentum" headingId="graph-momentum">
        {momentum ? (
          <div className="glass-hud grid grid-cols-2 gap-6 rounded-sm p-6 md:grid-cols-5">
            <MomentumGauge label="Performance" momentum={momentum.performance} />
            <MomentumGauge label="Content" momentum={momentum.content} accent="electric" />
            <MomentumGauge label="Audience" momentum={momentum.audience} accent="emerald" />
            <MomentumGauge label="Recruiting" momentum={momentum.recruiting} />
            <MomentumGauge
              label="Opportunity"
              momentum={momentum.opportunity}
              accent="electric"
            />
          </div>
        ) : (
          <p className="text-sm text-muted">
            Scores appear after enough training, content, and recruiting evidence is
            on your graph. A missing measurement is not scored as a low one.
          </p>
        )}
      </Panel>

      <Panel title="Measured trends" headingId="graph-trends">
        {trends.length === 0 ? (
          <p className="text-sm text-muted">
            No trend windows have been computed yet. A trend needs at least two
            measurements in the same window.
          </p>
        ) : (
          <ul className="space-y-2">
            {trends.map((row) => (
              <li
                key={row.id}
                className="rounded-sm border border-white/10 px-4 py-3 text-sm"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <p className="text-white">
                    {row.attributeKey ?? domainLabel(row.domain)}
                    <span className="ml-2 text-gold">{row.direction}</span>
                  </p>
                  <p className="text-xs text-muted">
                    {row.window} window · {row.sampleCount} sample
                    {row.sampleCount === 1 ? "" : "s"}
                  </p>
                </div>
                <p className="mt-1 text-xs text-muted">
                  {formatDate(row.windowStart)} – {formatDate(row.windowEnd)} ·
                  computed {formatDate(row.computedAt)}
                  {row.computedByLabel ? ` by ${row.computedByLabel}` : ""}
                  {row.scoreDelta != null ? ` · change ${row.scoreDelta}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Known blockers" headingId="graph-barriers">
        {barriers.length === 0 ? (
          <p className="text-sm text-muted">No blockers are recorded.</p>
        ) : (
          <ul className="space-y-2">
            {barriers.map((row) => (
              <li
                key={row.id}
                className="rounded-sm border border-white/10 px-4 py-3 text-sm"
              >
                <p className="text-white">{row.title}</p>
                {row.description ? (
                  <p className="mt-1 text-xs text-white/70">{row.description}</p>
                ) : null}
                <p className="mt-1 text-xs text-muted">
                  {domainLabel(row.domain)} · {row.status} · added{" "}
                  {formatDate(row.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

export type AthleteGraphTabContent =
  | { tab: "profile"; identity: GraphIdentity; canEdit: boolean }
  | {
      tab: "sources";
      integrations: GraphSourcesTab["integrations"];
      domains: GraphSourcesTab["domains"];
      lastUpdatedAt: string | null;
    }
  | {
      tab: "evidence";
      observations: GraphEvidenceRow[];
      supporting: GraphSupportingEvidence[];
      observationsTruncated: boolean;
      supportingTruncated: boolean;
    }
  | {
      tab: "progress";
      momentum: MomentumScores | null;
      trends: GraphTrendRow[];
      barriers: GraphBarrierRow[];
    };

export function AthleteGraphWorkspace({
  athleteId,
  displayName,
  activeTab,
  content,
}: {
  /**
   * The authorized athlete this page was rendered for. Passed to the identity
   * form so a save cannot land on a different athlete if the active selection
   * changes while the form is open.
   */
  athleteId: string;
  displayName: string;
  activeTab: AthleteGraphTabId;
  content: AthleteGraphTabContent;
}) {
  return (
    <div className="space-y-6 overflow-x-hidden">
      <header className="space-y-1">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          Athlete Graph
        </p>
        <h1 className="font-display text-2xl text-white sm:text-3xl">{displayName}</h1>
        <p className="max-w-2xl text-sm text-muted">
          Connected systems, what they currently know, what changed, and where
          each record came from.
        </p>
      </header>

      <SurfaceTabLinks
        label="Athlete Graph sections"
        tabs={ATHLETE_GRAPH_TABS}
        activeId={activeTab}
        hrefFor={(id) => `/dashboard/athlete-graph?tab=${id}`}
      />

      {content.tab === "evidence" ? (
        <EvidenceTab
          observations={content.observations}
          supporting={content.supporting}
          observationsTruncated={content.observationsTruncated}
          supportingTruncated={content.supportingTruncated}
        />
      ) : content.tab === "sources" ? (
        <SourcesTab
          integrations={content.integrations}
          domains={content.domains}
          lastUpdatedAt={content.lastUpdatedAt}
        />
      ) : content.tab === "progress" ? (
        <ProgressTab
          momentum={content.momentum}
          trends={content.trends}
          barriers={content.barriers}
        />
      ) : (
        <ProfileTab
          athleteId={athleteId}
          identity={content.identity}
          canEdit={content.canEdit}
        />
      )}
    </div>
  );
}

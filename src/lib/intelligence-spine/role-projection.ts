import type { AthleteRelationshipType } from "@/db/schema";
import type { StakeholderRole } from "./contract";
import type { IntelligenceBundle } from "./assemble";
import { canRoleReadEventType, canRoleReadGraphNode } from "./role-access";

/**
 * The viewer role is derived from the caller's stored relationship to the
 * athlete. It is never taken from a query string or a client selector, so a
 * signed-in coach cannot request the athlete's own projection.
 */
const RELATIONSHIP_STAKEHOLDER_ROLES: Record<AthleteRelationshipType, StakeholderRole> = {
  athlete_self: "athlete",
  guardian: "parent",
  coach: "coach",
  trainer: "coach",
  authorized_operator: "administrator",
};

export function stakeholderRoleForRelationship(
  relationshipType: AthleteRelationshipType | null | undefined,
): StakeholderRole {
  if (!relationshipType) return "coach";
  return RELATIONSHIP_STAKEHOLDER_ROLES[relationshipType] ?? "coach";
}

/**
 * Connectivity, sync, computation timing, and AI-fallback details describe how
 * the platform ran, not the athlete. They are operator detail.
 */
export function diagnosticsAllowedForScope(readScope: readonly string[]): boolean {
  return readScope.includes("operator_only");
}

export type IntelligenceProjectionNotice = {
  viewerRole: StakeholderRole;
  /** Graph nodes withheld from this role, so the UI can say so honestly. */
  withheldGraphNodeCount: number;
  /** Report metadata rows withheld from this role. */
  withheldReportCount: number;
  diagnosticsIncluded: boolean;
};

export type ProjectedIntelligenceBundle = IntelligenceBundle & {
  projection: IntelligenceProjectionNotice;
};

/**
 * Apply field-level access to every projection in the bundle before it is
 * serialized. Passport filtering already happens during assembly; this closes
 * the graph, report-metadata, brief, and diagnostics paths that were previously
 * serialized in full.
 */
export function projectIntelligenceForRole(opts: {
  bundle: IntelligenceBundle;
  viewerRole: StakeholderRole;
  includeDiagnostics: boolean;
}): ProjectedIntelligenceBundle {
  const { bundle, viewerRole, includeDiagnostics } = opts;

  const visibleNodes = bundle.graph.nodes.filter((node) =>
    canRoleReadGraphNode(viewerRole, node.id),
  );
  const withheldGraphNodeCount = bundle.graph.nodes.length - visibleNodes.length;

  const visibleReports = bundle.reports.filter((report) => {
    if (!canRoleReadEventType(viewerRole, report.eventType)) return false;
    if (report.sourceApp === "gamespeed") {
      const privateOk =
        viewerRole === "athlete" ||
        viewerRole === "parent" ||
        viewerRole === "administrator";
      if (!privateOk && report.sharingScope !== "share_safe") return false;
    }
    return true;
  });
  const withheldReportCount = bundle.reports.length - visibleReports.length;

  /*
   * Evidence ids only stay quotable when the projection they came from is
   * readable; otherwise a withheld node would still leak through Autopilot or a
   * brief citation.
   */
  const readableEvidenceIds = new Set(visibleReports.map((report) => report.eventId));
  const keepEvidence = (ids: string[]) => ids.filter((id) => readableEvidenceIds.has(id));

  const gamespeedPrivateOk =
    viewerRole === "athlete" ||
    viewerRole === "parent" ||
    viewerRole === "administrator";

  const graph = {
    ...bundle.graph,
    nodes: visibleNodes
      .map((node) => {
        const evidenceEventIds = keepEvidence(node.evidenceEventIds);
        if (node.id === "gamespeed_practice") {
          return {
            ...node,
            evidenceEventIds,
            evidenceCount: evidenceEventIds.length,
            currentState:
              evidenceEventIds.length === 0
                ? "no_evidence"
                : evidenceEventIds.length >= 3
                  ? "active"
                  : "emerging",
          };
        }
        return {
          ...node,
          evidenceEventIds,
        };
      })
      .filter(
        (node) =>
          node.id !== "gamespeed_practice" ||
          node.evidenceCount > 0 ||
          gamespeedPrivateOk,
      ),
    totalEvidence: visibleReports.length,
    sourceApps: [...new Set(visibleNodes.flatMap((node) => node.sourceApps))],
  };

  const autopilot = {
    ...bundle.autopilot,
    actions: bundle.autopilot.actions.map((action) => ({
      ...action,
      linkedEvidenceEventIds: keepEvidence(action.linkedEvidenceEventIds),
    })),
  };

  const briefs = bundle.briefs
    .filter((brief) => brief.role === viewerRole)
    .map((brief) => ({
      ...brief,
      evidenceEventIds: keepEvidence(brief.evidenceEventIds),
    }));

  return {
    ...bundle,
    reports: visibleReports.map((report) =>
      includeDiagnostics ? report : { ...report, identityStatus: "not_disclosed" },
    ),
    graph,
    autopilot,
    briefs,
    sync: includeDiagnostics ? bundle.sync : [],
    connectivity: includeDiagnostics ? bundle.connectivity : [],
    gamespeedConnection: gamespeedPrivateOk
      ? bundle.gamespeedConnection
      : {
          sourceApp: "gamespeed" as const,
          status: "not_connected" as const,
          externalAthleteId: null,
          consentedAt: null,
          backfillConsentedAt: null,
          lastSyncAt: null,
          disconnectedAt: null,
          linkedReportCount: 0,
          reason: "GameSpeed connection details are private to the athlete.",
        },
    ai: includeDiagnostics
      ? bundle.ai
      : { used: bundle.ai.used, fallbackReason: null, stale: bundle.ai.stale },
    projection: {
      viewerRole,
      withheldGraphNodeCount,
      withheldReportCount,
      diagnosticsIncluded: includeDiagnostics,
    },
  };
}

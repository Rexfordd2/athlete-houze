import "server-only";

import type { DbExecutor } from "@/db/client";
import {
  buildSourceConnectivity,
  buildSyncStatus,
  listReportsForAthlete,
  loadNilRosterConnectionView,
  loadVantaConnectionView,
  buildAthleteGraphFromReports,
} from "@/lib/intelligence-spine";
import {
  buildIntegrationInventory,
  type IntegrationInventoryItem,
} from "@/lib/integrations";
import type { GraphNodeState } from "@/lib/intelligence-spine/graph";

export type GraphSourcesTab = {
  integrations: IntegrationInventoryItem[];
  domains: Array<{
    id: string;
    label: string;
    domain: string;
    status: string;
    trend: GraphNodeState["trend"];
    confidence: number | null;
    lastUpdatedAt: string | null;
    sources: string[];
    evidenceCount: number;
  }>;
  lastUpdatedAt: string | null;
};

export async function loadGraphSourcesTab(
  db: DbExecutor,
  athleteId: string,
): Promise<GraphSourcesTab> {
  const reports = await listReportsForAthlete(db, athleteId);
  const sync = buildSyncStatus(reports);
  let nilConnection: Awaited<ReturnType<typeof loadNilRosterConnectionView>> | null =
    null;
  let vantaConnection: Awaited<ReturnType<typeof loadVantaConnectionView>> | null =
    null;
  try {
    nilConnection = await loadNilRosterConnectionView(db, athleteId);
  } catch {
    nilConnection = null;
  }
  try {
    vantaConnection = await loadVantaConnectionView(db, athleteId);
  } catch {
    vantaConnection = null;
  }
  const connectivity = buildSourceConnectivity({
    sync,
    connections: [
      ...(nilConnection
        ? [
            {
              sourceApp: "nil_roster",
              status: nilConnection.status,
              enrollmentKind: nilConnection.enrollmentKind,
              consentedAt: nilConnection.consentedAt,
              lastSyncAt: nilConnection.lastSyncAt,
              productionReportCount: nilConnection.productionReportCount,
              canaryReportCount: nilConnection.canaryReportCount,
            },
          ]
        : []),
      ...(vantaConnection
        ? [
            {
              sourceApp: "vanta",
              status: vantaConnection.status,
              consentedAt: vantaConnection.consentedAt,
              lastSyncAt: vantaConnection.lastSyncAt,
            },
          ]
        : []),
    ],
  });
  const graph = buildAthleteGraphFromReports(reports);
  return {
    integrations: buildIntegrationInventory({ connectivity }),
    domains: graph.nodes.map((node) => ({
      id: node.id,
      label: node.label,
      domain: node.domain,
      status: node.currentState,
      trend: node.trend,
      confidence: node.confidence,
      lastUpdatedAt: node.lastUpdatedAt,
      sources: node.sourceApps,
      evidenceCount: node.evidenceCount,
    })),
    lastUpdatedAt: graph.lastUpdatedAt,
  };
}

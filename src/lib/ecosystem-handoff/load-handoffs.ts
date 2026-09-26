import "server-only";

import type { DbExecutor } from "@/db/client";
import {
  buildSourceConnectivity,
  buildSyncStatus,
  listReportsForAthlete,
  loadNilRosterConnectionView,
} from "@/lib/intelligence-spine";
import {
  buildEcosystemHandoffs,
  type EcosystemHandoffContext,
  type EcosystemHandoffPlan,
} from "./build-handoffs";
import { resolveHandoffLaunchUrls } from "./launch-url";

/**
 * Load the outbound task plan for one athlete.
 *
 * The connectivity read is the same pair `@/lib/athlete-graph/load-graph-sources`
 * already performs — linked reports plus NIL Roster pairing — so connection
 * status on a handoff card cannot disagree with the Athlete Graph Sources tab.
 *
 * A failed read produces *no* cards rather than cards with an optimistic status.
 * An unknown connection state must never be rendered as Connected, and offering
 * a task whose sync explanation might be wrong is worse than offering nothing.
 */
export async function loadEcosystemHandoffPlan(
  db: DbExecutor,
  athleteId: string,
  /**
   * Concrete activities established elsewhere. Vanta, Secrets to Athleticism,
   * and NIL Base produce no card without one, so this is how a real scheduled
   * assessment or assigned portal task reaches the contract.
   */
  activities: Pick<
    EcosystemHandoffContext,
    "vantaActivity" | "secretsLesson" | "nilBaseTask" | "nilRosterOpportunity"
  > = {},
): Promise<EcosystemHandoffPlan> {
  const reports = await listReportsForAthlete(db, athleteId);
  const sync = buildSyncStatus(reports);

  let nilConnection: Awaited<
    ReturnType<typeof loadNilRosterConnectionView>
  > | null = null;
  try {
    nilConnection = await loadNilRosterConnectionView(db, athleteId);
  } catch {
    nilConnection = null;
  }

  const connectivity = buildSourceConnectivity({
    sync,
    connections: nilConnection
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
      : [],
  });

  return buildEcosystemHandoffs({
    connectivity,
    launchUrls: resolveHandoffLaunchUrls().urls,
    nilRoster: nilConnection
      ? {
          status: nilConnection.status,
          productionReportCount: nilConnection.productionReportCount,
        }
      : null,
    ...activities,
  });
}

/** The honest empty plan, for a read that failed. */
export function emptyEcosystemHandoffPlan(): EcosystemHandoffPlan {
  return { handoffs: [], suppressed: [] };
}

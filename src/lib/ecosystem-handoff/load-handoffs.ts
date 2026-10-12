import "server-only";

import { and, eq, inArray, isNull } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import {
  athleteDomainBarriers,
  athleteProfiles,
  guardians,
} from "@/db/schema";
import {
  buildSourceConnectivity,
  buildSyncStatus,
  listReportsForAthlete,
  loadNilRosterConnectionView,
} from "@/lib/intelligence-spine";
import type { StakeholderRole } from "@/lib/intelligence-spine/contract";
import {
  buildEcosystemHandoffs,
  type EcosystemHandoffContext,
  type EcosystemHandoffPlan,
} from "./build-handoffs";
import {
  constraintsFromSavedRows,
  constraintsVisibleToRole,
  developmentFactsFromReports,
  type DevelopmentConstraints,
} from "./development-task";
import { resolveHandoffLaunchUrls } from "./launch-url";

const LIVE_BARRIER_STATUSES = ["open", "mitigating"] as const;

/**
 * Profile goals, a guardian link, and schedule/academic barrier domains.
 *
 * Barrier titles are not selected. A domain may only produce the fixed timing
 * sentence, and coach-facing roles lose even that sentence.
 */
async function loadDevelopmentConstraints(
  db: DbExecutor,
  athleteId: string,
  viewerRole: StakeholderRole | null,
): Promise<DevelopmentConstraints | null> {
  let guardianPresent = false;
  let goals: string[] | null = null;
  let openBarrierDomains: string[] = [];

  try {
    const [guardian] = await db
      .select({ id: guardians.id })
      .from(guardians)
      .where(eq(guardians.athleteId, athleteId))
      .limit(1);
    guardianPresent = Boolean(guardian);
  } catch {
    guardianPresent = false;
  }

  try {
    const [profile] = await db
      .select({ goals: athleteProfiles.goals })
      .from(athleteProfiles)
      .where(eq(athleteProfiles.athleteId, athleteId))
      .limit(1);
    goals = profile?.goals ?? null;
  } catch {
    goals = null;
  }

  try {
    const barriers = await db
      .select({ domain: athleteDomainBarriers.domain })
      .from(athleteDomainBarriers)
      .where(
        and(
          eq(athleteDomainBarriers.athleteId, athleteId),
          inArray(athleteDomainBarriers.status, [...LIVE_BARRIER_STATUSES]),
          isNull(athleteDomainBarriers.archivedAt),
        ),
      )
      .limit(20);
    openBarrierDomains = barriers.map((row) => row.domain);
  } catch {
    openBarrierDomains = [];
  }

  return constraintsVisibleToRole(
    constraintsFromSavedRows({ guardianPresent, goals, openBarrierDomains }),
    viewerRole,
  );
}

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
  options?: { viewerRole?: StakeholderRole | null; now?: Date },
): Promise<EcosystemHandoffPlan> {
  /*
   * Concurrent because the two reads are independent: linked reports come from
   * `app_reports`, pairing from `athlete_external_identities` plus
   * `athlete_source_connect_intents`, and neither informs the other.
   *
   * Measured on the preview database with the Neon HTTP driver that Cloudflare
   * Workers actually uses. `listReportsForAthlete` + `loadNilRosterConnectionView`:
   * sequential previous median ~323 ms (4 round trips) versus concurrent preview
   * Neon HTTP median ~246 ms (3 round trips). Under local
   * postgres-js the gain is zero because that client is configured `max: 1` and
   * queues on one connection — which is why the driver matters when measuring
   * this, not just when running it.
   *
   * Failure semantics are unchanged and still fail-closed. A reports rejection
   * propagates to the caller, which yields the empty plan rather than cards with
   * an assumed status. A pairing rejection stays swallowed to `null`, which
   * leaves NIL Roster unconnected and therefore card-less.
   */
  const [reports, nilConnection] = await Promise.all([
    listReportsForAthlete(db, athleteId),
    loadNilRosterConnectionView(db, athleteId).catch(
      () => null as Awaited<ReturnType<typeof loadNilRosterConnectionView>> | null,
    ),
  ]);
  const sync = buildSyncStatus(reports);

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

  const developmentConstraints = await loadDevelopmentConstraints(
    db,
    athleteId,
    options?.viewerRole ?? "athlete",
  ).catch(() => null);

  return buildEcosystemHandoffs({
    connectivity,
    launchUrls: resolveHandoffLaunchUrls().urls,
    nilRoster: nilConnection
      ? {
          status: nilConnection.status,
          productionReportCount: nilConnection.productionReportCount,
        }
      : null,
    developmentReports: developmentFactsFromReports(reports),
    developmentConstraints,
    now: options?.now,
    ...activities,
  });
}

/** The honest empty plan, for a read that failed. */
export function emptyEcosystemHandoffPlan(): EcosystemHandoffPlan {
  return { handoffs: [], suppressed: [], developmentHistory: [] };
}

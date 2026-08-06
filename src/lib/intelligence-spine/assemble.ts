import { and, desc, eq, isNotNull } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import {
  appReports,
  athletes,
  intelligenceBriefs,
  intelligenceSnapshots,
  type AppReportRow,
} from "@/db/schema";
import { buildAthleteGraphFromReports } from "./graph";
import { buildPassportFromReports } from "./passport";
import { computeSpineMomentum, evidenceVersionFromReports } from "./momentum";
import { buildAutopilotFromIntelligence } from "./autopilot";
import {
  generateStakeholderBriefs,
  type StakeholderBrief,
} from "./interpret";
import type { StakeholderRole } from "./contract";

export type SyncStatus = {
  sourceApp: string;
  lastSuccessAt: string | null;
  reportCount: number;
  stale: boolean;
};

export type IntelligenceBundle = {
  athleteId: string;
  displayName: string;
  evidenceVersion: string;
  reports: Array<{
    eventId: string;
    eventType: string;
    sourceApp: string;
    occurredAt: string;
    identityStatus: string;
  }>;
  sync: SyncStatus[];
  graph: ReturnType<typeof buildAthleteGraphFromReports>;
  passport: ReturnType<typeof buildPassportFromReports>;
  momentum: ReturnType<typeof computeSpineMomentum>;
  autopilot: ReturnType<typeof buildAutopilotFromIntelligence>;
  briefs: StakeholderBrief[];
  ai: { used: boolean; fallbackReason: string | null; stale: boolean };
  states: {
    empty: boolean;
    partial: boolean;
    unauthorized?: boolean;
  };
};

const STALE_MS = 14 * 24 * 60 * 60 * 1000;

export async function listReportsForAthlete(
  db: DbExecutor,
  athleteId: string,
): Promise<AppReportRow[]> {
  return db
    .select()
    .from(appReports)
    .where(eq(appReports.athleteId, athleteId))
    .orderBy(desc(appReports.occurredAt));
}

export function buildSyncStatus(reports: AppReportRow[], now = new Date()): SyncStatus[] {
  const apps = ["vanta", "nil_roster"] as const;
  return apps.map((sourceApp) => {
    const subset = reports.filter((r) => r.sourceApp === sourceApp);
    const last = subset[0]?.occurredAt ?? null;
    return {
      sourceApp,
      lastSuccessAt: last?.toISOString() ?? null,
      reportCount: subset.length,
      stale: !last || now.getTime() - last.getTime() > STALE_MS,
    };
  });
}

export async function assembleAthleteIntelligence(
  db: DbExecutor,
  opts: {
    athleteId: string;
    viewerRole: StakeholderRole;
    persist?: boolean;
    aiInterpret?: (prompt: string) => Promise<unknown>;
  },
): Promise<IntelligenceBundle> {
  const [athlete] = await db
    .select({
      id: athletes.id,
      displayName: athletes.displayName,
    })
    .from(athletes)
    .where(eq(athletes.id, opts.athleteId))
    .limit(1);

  const reports = await listReportsForAthlete(db, opts.athleteId);
  const evidenceVersion = evidenceVersionFromReports(reports);
  const graph = buildAthleteGraphFromReports(reports);
  const momentum = computeSpineMomentum(reports);
  const passport = buildPassportFromReports({
    athleteId: opts.athleteId,
    viewerRole: opts.viewerRole,
    reports,
    displayName: athlete?.displayName,
  });
  const autopilot = buildAutopilotFromIntelligence({
    reports,
    momentum,
    graph,
  });

  const { briefs, aiUsed, aiFallbackReason } = await generateStakeholderBriefs({
    reports,
    momentum,
    graph,
    autopilot,
    evidenceVersion,
    roles: [opts.viewerRole],
    aiInterpret: opts.aiInterpret,
  });

  if (opts.persist && athlete) {
    await db
      .insert(intelligenceSnapshots)
      .values({
        athleteId: opts.athleteId,
        evidenceVersion,
        graphJson: graph as unknown as Record<string, unknown>,
        passportJson: passport as unknown as Record<string, unknown>,
        momentumJson: momentum as unknown as Record<string, unknown>,
        autopilotJson: autopilot as unknown as Record<string, unknown>,
        reportCount: reports.length,
      })
      .onConflictDoNothing();

    for (const brief of briefs) {
      await db.insert(intelligenceBriefs).values({
        athleteId: opts.athleteId,
        stakeholderRole: brief.role,
        briefJson: brief as unknown as Record<string, unknown>,
        evidenceVersion,
        evidenceEventIds: brief.evidenceEventIds,
        generator: brief.generator,
        generatedAt: new Date(brief.generatedAt),
        staleAfter: new Date(Date.now() + STALE_MS),
      });
    }
  }

  const sync = buildSyncStatus(reports);
  const empty = reports.length === 0;
  const partial = sync.some((s) => s.reportCount === 0) && !empty;

  return {
    athleteId: opts.athleteId,
    displayName: athlete?.displayName ?? "Athlete",
    evidenceVersion,
    reports: reports.map((r) => ({
      eventId: r.eventId,
      eventType: r.eventType,
      sourceApp: r.sourceApp,
      occurredAt: r.occurredAt.toISOString(),
      identityStatus: r.identityStatus,
    })),
    sync,
    graph,
    passport,
    momentum,
    autopilot,
    briefs,
    ai: {
      used: aiUsed,
      fallbackReason: aiFallbackReason,
      stale: false,
    },
    states: { empty, partial },
  };
}

export async function listAcceptedReportsForQuery(
  db: DbExecutor,
  athleteId: string,
) {
  return db
    .select({
      id: appReports.id,
      eventId: appReports.eventId,
      eventType: appReports.eventType,
      sourceApp: appReports.sourceApp,
      occurredAt: appReports.occurredAt,
      reportedAt: appReports.reportedAt,
      identityStatus: appReports.identityStatus,
      processingStatus: appReports.processingStatus,
    })
    .from(appReports)
    .where(
      and(eq(appReports.athleteId, athleteId), isNotNull(appReports.athleteId)),
    )
    .orderBy(desc(appReports.occurredAt));
}

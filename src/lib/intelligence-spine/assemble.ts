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
import {
  buildSourceConnectivity,
  type SourceConnectivity,
} from "./connectivity";
import {
  loadNilRosterConnectionView,
  type NilRosterConnectionView,
} from "./nil-roster-connect";
import {
  loadVantaConnectionView,
  type VantaConnectionView,
} from "./vanta-connect";
import {
  recordProjectionFailure,
  recordProjectionSuccess,
  recordIntelligenceMetric,
} from "./observability";
import { analyzeCrossSource, type IntelligenceAnalysis } from "./cross-source";
import { mergeIntelligenceIntoAutopilot } from "./promote-actions";
import {
  buildIntegrationInventory,
  extractSignalsFromReports,
  persistAthleteSignals,
  upsertSignals,
  type AthleteSignal,
  type IntegrationInventoryItem,
} from "@/lib/integrations";

export type SyncStatus = {
  sourceApp: string;
  lastSuccessAt: string | null;
  reportCount: number;
  stale: boolean;
};

export type IntelligenceSurfaceState =
  | "empty"
  | "partial"
  | "source_disconnected"
  | "processing"
  | "ready"
  | "stale"
  | "conflicting"
  | "permission_denied"
  | "recoverable_error"
  | "non_recoverable_error";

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
  connectivity: SourceConnectivity[];
  nilRosterConnection: NilRosterConnectionView;
  vantaConnection: VantaConnectionView;
  graph: ReturnType<typeof buildAthleteGraphFromReports>;
  passport: ReturnType<typeof buildPassportFromReports>;
  momentum: ReturnType<typeof computeSpineMomentum>;
  autopilot: ReturnType<typeof buildAutopilotFromIntelligence>;
  briefs: StakeholderBrief[];
  signals?: AthleteSignal[];
  integrations?: IntegrationInventoryItem[];
  analysis?: IntelligenceAnalysis;
  ai: { used: boolean; fallbackReason: string | null; stale: boolean };
  computation: {
    lastSuccessfulAt: string;
    lastFailedAt: string | null;
  };
  states: {
    empty: boolean;
    partial: boolean;
    sourceDisconnected: boolean;
    processing: boolean;
    ready: boolean;
    stale: boolean;
    conflicting: boolean;
    unauthorized?: boolean;
    surface: IntelligenceSurfaceState;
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
  const apps = ["vanta", "nil_roster", "athlete_houze", "gamespeed"] as const;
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

export function deriveIntelligenceSurfaceState(opts: {
  empty: boolean;
  partial: boolean;
  stale: boolean;
  conflicting: boolean;
  sourceDisconnected: boolean;
  unauthorized?: boolean;
}): IntelligenceSurfaceState {
  if (opts.unauthorized) return "permission_denied";
  if (opts.conflicting) return "conflicting";
  if (opts.empty && opts.sourceDisconnected) return "source_disconnected";
  if (opts.empty) return "empty";
  if (opts.stale) return "stale";
  if (opts.partial) return "partial";
  return "ready";
}

export async function assembleAthleteIntelligence(
  db: DbExecutor,
  opts: {
    athleteId: string;
    viewerRole: StakeholderRole;
    persist?: boolean;
    aiInterpret?: (prompt: string) => Promise<unknown>;
    /** Optional domain-adapter signals. Callers may pass FitMap/other adapters; this module never imports them. */
    extraSignals?: AthleteSignal[];
  },
): Promise<IntelligenceBundle> {
  try {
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
    const signals = upsertSignals(
      extractSignalsFromReports(reports),
      opts.extraSignals ?? [],
    );
    const sync = buildSyncStatus(reports);
    let nilConnection: Awaited<ReturnType<typeof loadNilRosterConnectionView>> | null =
      null;
    try {
      nilConnection = await loadNilRosterConnectionView(db, opts.athleteId);
    } catch {
      nilConnection = null;
    }
    let vantaConnection: Awaited<ReturnType<typeof loadVantaConnectionView>> | null =
      null;
    try {
      vantaConnection = await loadVantaConnectionView(db, opts.athleteId);
    } catch {
      vantaConnection = null;
    }
    const connectivity = buildSourceConnectivity({
      sync,
      connections: [
        ...(nilConnection
          ? [
              {
                sourceApp: "nil_roster" as const,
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
                sourceApp: "vanta" as const,
                status: vantaConnection.status,
                enrollmentKind: vantaConnection.enrollmentKind,
                consentedAt: vantaConnection.consentedAt,
                lastSyncAt: null,
                productionReportCount: 0,
                canaryReportCount: 0,
              },
            ]
          : []),
      ],
    });
    const integrations = buildIntegrationInventory({ connectivity });
    const analysis = analyzeCrossSource({
      reports,
      graph,
      momentum,
      integrations,
      evidenceVersion,
      signals,
    });
    const fallbackAutopilot = buildAutopilotFromIntelligence({
      reports,
      momentum,
      graph,
    });
    const autopilot = mergeIntelligenceIntoAutopilot({
      analysis,
      fallback: fallbackAutopilot,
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

    if (aiFallbackReason) {
      recordIntelligenceMetric("ai_provider_failures");
    }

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

      try {
        await persistAthleteSignals(db, signals);
      } catch {
        // Signals table may not be migrated yet. Assembly still returns in-memory signals.
      }
    }

    const empty = reports.length === 0;
    const partial =
      sync
        .filter((s) => s.sourceApp === "vanta" || s.sourceApp === "nil_roster")
        .some((s) => s.reportCount === 0) && !empty;
    const stale = sync
      .filter((s) => s.sourceApp === "vanta" || s.sourceApp === "nil_roster")
      .some((s) => s.reportCount > 0 && s.stale);
    const conflicting = reports.some((r) => r.identityStatus === "conflict");
    const sourceDisconnected = connectivity
      .filter((c) => c.sourceApp === "vanta" || c.sourceApp === "nil_roster")
      .every((c) => c.status === "Not connected");
    const ready = !empty && !partial && !stale && !conflicting;
    const surface = deriveIntelligenceSurfaceState({
      empty,
      partial,
      stale,
      conflicting,
      sourceDisconnected,
    });

    if (stale) {
      recordIntelligenceMetric("stale_evidence_views");
    }

    const computedAt = new Date().toISOString();
    recordProjectionSuccess(new Date(computedAt));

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
      connectivity,
      nilRosterConnection: nilConnection ?? {
        sourceApp: "nil_roster",
        status: "not_connected",
        enrollmentKind: "none",
        externalAthleteId: null,
        consentedAt: null,
        backfillConsentedAt: null,
        lastSyncAt: null,
        disconnectedAt: null,
        linkedReportCount: 0,
        productionReportCount: 0,
        canaryReportCount: 0,
        reason:
          "NIL Roster connection status could not be loaded. Connected is not claimed.",
      },
      vantaConnection: vantaConnection ?? {
        sourceApp: "vanta",
        status: "not_connected",
        enrollmentKind: "none",
        externalAthleteId: null,
        consentedAt: null,
        disconnectedAt: null,
        reason:
          "Vanta connection status could not be loaded. Connected is not claimed.",
      },
      graph,
      passport,
      momentum,
      autopilot,
      briefs,
      signals,
      integrations,
      analysis,
      ai: {
        used: aiUsed,
        fallbackReason: aiFallbackReason,
        stale: false,
      },
      computation: {
        lastSuccessfulAt: computedAt,
        lastFailedAt: null,
      },
      states: {
        empty,
        partial,
        sourceDisconnected,
        processing: false,
        ready,
        stale,
        conflicting,
        surface,
      },
    };
  } catch (error) {
    recordProjectionFailure();
    throw error;
  }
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

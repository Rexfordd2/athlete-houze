import type { DbExecutor } from "@/db/client";
import { withDbTimeout } from "@/db/client";
import {
  listAttributeDefinitions,
  listBarriersForAthlete,
  listEvidenceForAthlete,
  listObservationsForAthlete,
  listTrendsForAthlete,
  type GraphAccessContext,
} from "@/lib/athlete-graph/progressive-repository";
import { buildJourneyOverview } from "./build-overview";
import { listLabExperimentsFromEvidence } from "./strategy-lab";
import type {
  JourneyBarrierSignal,
  JourneyBoardSignals,
  JourneyDecideInput,
  JourneyEvidenceSignal,
  JourneyObservationSignal,
  JourneyOverview,
  JourneyTrendSignal,
} from "./types";

function mapObservations(
  rows: Awaited<ReturnType<typeof listObservationsForAthlete>>,
  attributeKeyById: Map<string, string>,
): JourneyObservationSignal[] {
  return rows.map((r) => ({
    id: r.id,
    athleteId: r.athleteId,
    domain: r.domain,
    attributeKey: attributeKeyById.get(r.attributeDefinitionId) ?? null,
    visibility: r.visibility,
    source: r.source,
    valueNumber: r.valueNumber,
    valueText: r.valueText,
    valueOrdinal: r.valueOrdinal,
    valueBoolean: r.valueBoolean,
    observedAt: r.observedAt.toISOString(),
    interpretation: r.interpretation,
    recommendedAction: r.recommendedAction,
    actionOwner: r.actionOwner,
    reviewAt: r.reviewAt?.toISOString() ?? null,
    confidenceScore: r.confidenceScore,
    evidenceId: r.evidenceId,
  }));
}

function mapBarriers(
  rows: Awaited<ReturnType<typeof listBarriersForAthlete>>,
): JourneyBarrierSignal[] {
  return rows.map((r) => ({
    id: r.id,
    athleteId: r.athleteId,
    domain: r.domain,
    title: r.title,
    description: r.description,
    status: r.status,
    visibility: r.visibility,
    notCommitmentEvidence: true,
  }));
}

function mapTrends(
  rows: Awaited<ReturnType<typeof listTrendsForAthlete>>,
): JourneyTrendSignal[] {
  return rows.map((r) => ({
    id: r.id,
    athleteId: r.athleteId,
    domain: r.domain,
    attributeKey: r.attributeKey,
    visibility: r.visibility,
    direction: r.direction,
    scoreDelta: r.scoreDelta,
    sampleCount: r.sampleCount,
    window: r.window,
  }));
}

function mapEvidence(
  rows: Awaited<ReturnType<typeof listEvidenceForAthlete>>,
): JourneyEvidenceSignal[] {
  return rows.map((r) => ({
    id: r.id,
    athleteId: r.athleteId,
    domain: r.domain,
    visibility: r.visibility,
    kind: r.kind,
    title: r.title,
    summary: r.summary,
    approvalStatus: r.approvalStatus,
    archivedAt: r.archivedAt?.toISOString() ?? null,
    confidenceScore: r.confidenceScore,
    metadata: (r.metadata ?? {}) as Record<string, unknown>,
  }));
}

export interface LoadJourneyOverviewOptions {
  board?: JourneyBoardSignals;
  filmStatus?: JourneyDecideInput["filmStatus"];
  gpaBandRisk?: boolean;
  transcriptPending?: boolean;
  isYouth?: boolean;
}

/**
 * Load visibility-filtered progressive Graph data and build Journey overview.
 * Returns empty onboarding overview when queries fail (e.g. schema not migrated).
 */
export async function loadJourneyOverview(
  db: DbExecutor,
  access: GraphAccessContext,
  options: LoadJourneyOverviewOptions = {},
): Promise<JourneyOverview> {
  try {
    const [observations, barriers, trends, evidence, attributeDefs] =
      await withDbTimeout(
        Promise.all([
          listObservationsForAthlete(db, access),
          listBarriersForAthlete(db, access),
          listTrendsForAthlete(db, access),
          listEvidenceForAthlete(db, access),
          listAttributeDefinitions(db),
        ]),
        6_000,
        "journey graph queries",
      );

    const attributeKeyById = new Map(
      attributeDefs.map((d) => [d.id, d.attributeKey] as const),
    );
    const mappedEvidence = mapEvidence(evidence);
    const labExperiments = listLabExperimentsFromEvidence(mappedEvidence);

    return buildJourneyOverview({
      athleteId: access.authorizedAthleteId,
      audience: access.audience,
      observations: mapObservations(observations, attributeKeyById),
      barriers: mapBarriers(barriers),
      trends: mapTrends(trends),
      evidence: mappedEvidence,
      labExperiments,
      board: options.board,
      filmStatus: options.filmStatus,
      gpaBandRisk: options.gpaBandRisk,
      transcriptPending: options.transcriptPending,
      isYouth: options.isYouth,
    });
  } catch {
    return buildJourneyOverview({
      athleteId: access.authorizedAthleteId,
      audience: access.audience,
      board: options.board,
      filmStatus: options.filmStatus ?? null,
    });
  }
}

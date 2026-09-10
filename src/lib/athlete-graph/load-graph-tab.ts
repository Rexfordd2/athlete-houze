import "server-only";

import { desc, eq, inArray, isNull, and } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import {
  athleteProfiles,
  athletes,
  recruitingTargets,
  schools,
} from "@/db/schema";
import {
  athleteDomainBarriers,
  athleteDomainTrends,
  athleteGraphAttributeDefinitions,
  athleteGraphEvidence,
  athleteObservations,
} from "@/db/schema/athlete-graph";
import type { GraphAccessContext } from "./progressive-repository";
import { scopesForAudience } from "./visibility";

/**
 * Each tab reads only what it renders, and every list is capped. The previous
 * page assembled the whole athlete graph on every visit even to show one panel.
 */
export const GRAPH_OBSERVATION_LIMIT = 60;
export const GRAPH_EVIDENCE_LIMIT = 40;
export const GRAPH_TREND_LIMIT = 40;
export const GRAPH_BARRIER_LIMIT = 20;
const TARGET_SCHOOL_LIMIT = 25;

export type GraphIdentity = {
  displayName: string;
  gradYear: number | null;
  positionCode: string | null;
  homeState: string | null;
  classification: string | null;
  primarySport: string | null;
  archetype: string | null;
  brandLane: string | null;
  goals: string[];
  strengths: string[];
  weaknesses: string[];
  playStyleNotes: string | null;
  targetSchoolNames: string[];
  profileUpdatedAt: string | null;
};

/**
 * One evidence row as the athlete and their support team read it: what was
 * measured, when it was observed, who reported it, the unit, and whether a
 * review is scheduled. Nothing is inferred when a field is absent.
 */
export type GraphEvidenceRow = {
  id: string;
  domain: string;
  attributeLabel: string;
  value: string | null;
  unit: string | null;
  observedAt: string;
  recordedAt: string;
  source: string;
  sourceSystem: string | null;
  recordedByLabel: string | null;
  visibility: string;
  reviewAt: string | null;
  confidenceScore: number | null;
  notes: string | null;
};

export type GraphSupportingEvidence = {
  id: string;
  title: string;
  summary: string | null;
  kind: string;
  domain: string | null;
  approvalStatus: string;
  visibility: string;
  createdAt: string;
  uri: string | null;
  recordedByLabel: string | null;
  sourceEntityType: string | null;
};

export type GraphTrendRow = {
  id: string;
  domain: string;
  attributeKey: string | null;
  window: string;
  windowStart: string;
  windowEnd: string;
  direction: string;
  scoreDelta: number | null;
  sampleCount: number;
  computedAt: string;
  computedByLabel: string | null;
};

export type GraphBarrierRow = {
  id: string;
  domain: string;
  title: string;
  description: string | null;
  status: string;
  createdAt: string;
};

function formatObservationValue(row: {
  valueNumber: number | null;
  valueText: string | null;
  valueBoolean: boolean | null;
  valueOrdinal: number | null;
  ordinalLabels: string[] | null;
}): string | null {
  if (row.valueNumber != null) return String(row.valueNumber);
  if (row.valueText) return row.valueText;
  if (row.valueBoolean != null) return row.valueBoolean ? "Yes" : "No";
  if (row.valueOrdinal != null) {
    return row.ordinalLabels?.[row.valueOrdinal] ?? `Level ${row.valueOrdinal}`;
  }
  return null;
}

export async function loadGraphProfileTab(
  db: DbExecutor,
  athleteId: string,
): Promise<GraphIdentity | null> {
  const [athlete] = await db
    .select({
      displayName: athletes.displayName,
      gradYear: athletes.gradYear,
      positionCode: athletes.positionCode,
      homeState: athletes.homeState,
      classification: athletes.classification,
      primarySport: athletes.primarySport,
    })
    .from(athletes)
    .where(eq(athletes.id, athleteId))
    .limit(1);

  if (!athlete) return null;

  const [profile] = await db
    .select({
      archetype: athleteProfiles.archetype,
      brandLane: athleteProfiles.brandLane,
      goals: athleteProfiles.goals,
      strengths: athleteProfiles.strengths,
      weaknesses: athleteProfiles.weaknesses,
      playStyleNotes: athleteProfiles.playStyleNotes,
      updatedAt: athleteProfiles.updatedAt,
    })
    .from(athleteProfiles)
    .where(eq(athleteProfiles.athleteId, athleteId))
    .limit(1);

  const targets = await db
    .select({ schoolName: schools.name })
    .from(recruitingTargets)
    .leftJoin(schools, eq(recruitingTargets.schoolId, schools.id))
    .where(eq(recruitingTargets.athleteId, athleteId))
    .orderBy(desc(recruitingTargets.createdAt))
    .limit(TARGET_SCHOOL_LIMIT);

  return {
    displayName: athlete.displayName,
    gradYear: athlete.gradYear ?? null,
    positionCode: athlete.positionCode ?? null,
    homeState: athlete.homeState ?? null,
    classification: athlete.classification ?? null,
    primarySport: athlete.primarySport ?? null,
    archetype: profile?.archetype ?? null,
    brandLane: profile?.brandLane ?? null,
    goals: profile?.goals ?? [],
    strengths: profile?.strengths ?? [],
    weaknesses: profile?.weaknesses ?? [],
    playStyleNotes: profile?.playStyleNotes ?? null,
    targetSchoolNames: targets
      .map((row) => row.schoolName)
      .filter((name): name is string => Boolean(name)),
    profileUpdatedAt: profile?.updatedAt?.toISOString() ?? null,
  };
}

export async function loadGraphEvidenceTab(
  db: DbExecutor,
  access: GraphAccessContext,
): Promise<{
  observations: GraphEvidenceRow[];
  supporting: GraphSupportingEvidence[];
  observationsTruncated: boolean;
  supportingTruncated: boolean;
}> {
  const scopes = scopesForAudience(access.audience, access.readScopes);
  if (scopes.length === 0) {
    return {
      observations: [],
      supporting: [],
      observationsTruncated: false,
      supportingTruncated: false,
    };
  }

  const [observationRows, evidenceRows] = await Promise.all([
    db
      .select({
        id: athleteObservations.id,
        domain: athleteObservations.domain,
        visibility: athleteObservations.visibility,
        source: athleteObservations.source,
        sourceSystem: athleteObservations.sourceSystem,
        valueNumber: athleteObservations.valueNumber,
        valueText: athleteObservations.valueText,
        valueBoolean: athleteObservations.valueBoolean,
        valueOrdinal: athleteObservations.valueOrdinal,
        unit: athleteObservations.unit,
        observedAt: athleteObservations.observedAt,
        recordedAt: athleteObservations.recordedAt,
        recordedByLabel: athleteObservations.recordedByLabel,
        confidenceScore: athleteObservations.confidenceScore,
        reviewAt: athleteObservations.reviewAt,
        notes: athleteObservations.notes,
        attributeLabel: athleteGraphAttributeDefinitions.label,
        attributeUnit: athleteGraphAttributeDefinitions.unit,
        ordinalLabels: athleteGraphAttributeDefinitions.ordinalLabels,
      })
      .from(athleteObservations)
      .leftJoin(
        athleteGraphAttributeDefinitions,
        eq(
          athleteObservations.attributeDefinitionId,
          athleteGraphAttributeDefinitions.id,
        ),
      )
      .where(
        and(
          eq(athleteObservations.athleteId, access.authorizedAthleteId),
          inArray(athleteObservations.visibility, [...scopes]),
          isNull(athleteObservations.archivedAt),
        ),
      )
      .orderBy(desc(athleteObservations.observedAt))
      .limit(GRAPH_OBSERVATION_LIMIT + 1),
    db
      .select({
        id: athleteGraphEvidence.id,
        title: athleteGraphEvidence.title,
        summary: athleteGraphEvidence.summary,
        kind: athleteGraphEvidence.kind,
        domain: athleteGraphEvidence.domain,
        approvalStatus: athleteGraphEvidence.approvalStatus,
        visibility: athleteGraphEvidence.visibility,
        createdAt: athleteGraphEvidence.createdAt,
        uri: athleteGraphEvidence.uri,
        recordedByLabel: athleteGraphEvidence.recordedByLabel,
        sourceEntityType: athleteGraphEvidence.sourceEntityType,
      })
      .from(athleteGraphEvidence)
      .where(
        and(
          eq(athleteGraphEvidence.athleteId, access.authorizedAthleteId),
          inArray(athleteGraphEvidence.visibility, [...scopes]),
          isNull(athleteGraphEvidence.archivedAt),
        ),
      )
      .orderBy(desc(athleteGraphEvidence.createdAt))
      .limit(GRAPH_EVIDENCE_LIMIT + 1),
  ]);

  return {
    observations: observationRows.slice(0, GRAPH_OBSERVATION_LIMIT).map((row) => ({
      id: row.id,
      domain: row.domain,
      attributeLabel: row.attributeLabel ?? "Unlabeled measurement",
      value: formatObservationValue({
        valueNumber: row.valueNumber,
        valueText: row.valueText,
        valueBoolean: row.valueBoolean,
        valueOrdinal: row.valueOrdinal,
        ordinalLabels: row.ordinalLabels ?? null,
      }),
      unit: row.unit ?? row.attributeUnit ?? null,
      observedAt: row.observedAt.toISOString(),
      recordedAt: row.recordedAt.toISOString(),
      source: row.source,
      sourceSystem: row.sourceSystem ?? null,
      recordedByLabel: row.recordedByLabel ?? null,
      visibility: row.visibility,
      reviewAt: row.reviewAt?.toISOString() ?? null,
      confidenceScore: row.confidenceScore ?? null,
      notes: row.notes ?? null,
    })),
    supporting: evidenceRows.slice(0, GRAPH_EVIDENCE_LIMIT).map((row) => ({
      id: row.id,
      title: row.title,
      summary: row.summary ?? null,
      kind: row.kind,
      domain: row.domain ?? null,
      approvalStatus: row.approvalStatus,
      visibility: row.visibility,
      createdAt: row.createdAt.toISOString(),
      uri: row.uri ?? null,
      recordedByLabel: row.recordedByLabel ?? null,
      sourceEntityType: row.sourceEntityType ?? null,
    })),
    observationsTruncated: observationRows.length > GRAPH_OBSERVATION_LIMIT,
    supportingTruncated: evidenceRows.length > GRAPH_EVIDENCE_LIMIT,
  };
}

export async function loadGraphProgressTab(
  db: DbExecutor,
  access: GraphAccessContext,
): Promise<{ trends: GraphTrendRow[]; barriers: GraphBarrierRow[] }> {
  const scopes = scopesForAudience(access.audience, access.readScopes);
  if (scopes.length === 0) return { trends: [], barriers: [] };

  const [trendRows, barrierRows] = await Promise.all([
    db
      .select({
        id: athleteDomainTrends.id,
        domain: athleteDomainTrends.domain,
        attributeKey: athleteDomainTrends.attributeKey,
        window: athleteDomainTrends.window,
        windowStart: athleteDomainTrends.windowStart,
        windowEnd: athleteDomainTrends.windowEnd,
        direction: athleteDomainTrends.direction,
        scoreDelta: athleteDomainTrends.scoreDelta,
        sampleCount: athleteDomainTrends.sampleCount,
        computedAt: athleteDomainTrends.computedAt,
        computedByLabel: athleteDomainTrends.computedByLabel,
      })
      .from(athleteDomainTrends)
      .where(
        and(
          eq(athleteDomainTrends.athleteId, access.authorizedAthleteId),
          inArray(athleteDomainTrends.visibility, [...scopes]),
        ),
      )
      .orderBy(desc(athleteDomainTrends.computedAt))
      .limit(GRAPH_TREND_LIMIT),
    db
      .select({
        id: athleteDomainBarriers.id,
        domain: athleteDomainBarriers.domain,
        title: athleteDomainBarriers.title,
        description: athleteDomainBarriers.description,
        status: athleteDomainBarriers.status,
        createdAt: athleteDomainBarriers.createdAt,
      })
      .from(athleteDomainBarriers)
      .where(
        and(
          eq(athleteDomainBarriers.athleteId, access.authorizedAthleteId),
          inArray(athleteDomainBarriers.visibility, [...scopes]),
          isNull(athleteDomainBarriers.archivedAt),
        ),
      )
      .orderBy(desc(athleteDomainBarriers.createdAt))
      .limit(GRAPH_BARRIER_LIMIT),
  ]);

  return {
    trends: trendRows.map((row) => ({
      id: row.id,
      domain: row.domain,
      attributeKey: row.attributeKey ?? null,
      window: row.window,
      windowStart: row.windowStart.toISOString(),
      windowEnd: row.windowEnd.toISOString(),
      direction: row.direction,
      scoreDelta: row.scoreDelta ?? null,
      sampleCount: row.sampleCount,
      computedAt: row.computedAt.toISOString(),
      computedByLabel: row.computedByLabel ?? null,
    })),
    barriers: barrierRows.map((row) => ({
      id: row.id,
      domain: row.domain,
      title: row.title,
      description: row.description ?? null,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

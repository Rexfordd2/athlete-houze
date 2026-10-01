import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import {
  athleteDomainBarriers,
  athleteDomainTrends,
  athleteGraphAttributeDefinitions,
  athleteGraphEvidence,
  athleteObservations,
  type AthleteDataVisibility,
  type AthleteGraphDomain,
  type AthleteObservationRow,
} from "@/db/schema/athlete-graph";
import { writeGraphAuditEvent } from "./audit";
import {
  filterPassportShareSafe,
  isPassportShareSafe,
  type PassportShareCandidate,
} from "./passport-allowlist";
import {
  validateObservationInput,
  type ObservationInput,
} from "./validate-observation";
import {
  assertSameAthlete,
  scopesForAudience,
  type GraphAudience,
} from "./visibility";

export interface GraphAccessContext {
  authorizedAthleteId: string;
  audience: GraphAudience;
  /** Optional override of read scopes (e.g. stakeholder can_read_scopes). */
  readScopes?: readonly AthleteDataVisibility[];
  actorUserId?: string | null;
  actorLabel?: string | null;
}

function allowedScopes(access: GraphAccessContext): readonly AthleteDataVisibility[] {
  return scopesForAudience(access.audience, access.readScopes);
}

export async function listAttributeDefinitions(
  db: DbExecutor,
  domain?: AthleteGraphDomain,
) {
  if (domain) {
    return db
      .select()
      .from(athleteGraphAttributeDefinitions)
      .where(
        and(
          eq(athleteGraphAttributeDefinitions.domain, domain),
          eq(athleteGraphAttributeDefinitions.isActive, true),
        ),
      )
      .orderBy(athleteGraphAttributeDefinitions.sortOrder);
  }
  return db
    .select()
    .from(athleteGraphAttributeDefinitions)
    .where(eq(athleteGraphAttributeDefinitions.isActive, true))
    .orderBy(
      athleteGraphAttributeDefinitions.domain,
      athleteGraphAttributeDefinitions.sortOrder,
    );
}

export async function listObservationsForAthlete(
  db: DbExecutor,
  access: GraphAccessContext,
  options?: { domain?: AthleteGraphDomain; includeArchived?: boolean },
): Promise<AthleteObservationRow[]> {
  assertSameAthlete(access.authorizedAthleteId, access.authorizedAthleteId);
  const scopes = allowedScopes(access);
  if (scopes.length === 0) return [];

  const conditions = [
    eq(athleteObservations.athleteId, access.authorizedAthleteId),
    inArray(athleteObservations.visibility, [...scopes]),
  ];
  if (!options?.includeArchived) {
    conditions.push(isNull(athleteObservations.archivedAt));
  }
  if (options?.domain) {
    conditions.push(eq(athleteObservations.domain, options.domain));
  }

  const rows = await db
    .select()
    .from(athleteObservations)
    .where(and(...conditions))
    .orderBy(desc(athleteObservations.observedAt));

  const sensitive = rows.some(
    (r) =>
      r.visibility === "athlete_private" || r.visibility === "operator_only",
  );
  if (sensitive && access.audience === "operator") {
    await writeGraphAuditEvent(db, {
      athleteId: access.authorizedAthleteId,
      actorUserId: access.actorUserId,
      actorLabel: access.actorLabel ?? "operator",
      action: "read_sensitive",
      entityType: "athlete_observations",
      entityId: access.authorizedAthleteId,
      summary: "Operator read included private/operator_only observations",
    });
  }

  return rows;
}

/**
 * Generic unfiltered query helper is intentionally not exported.
 * Cross-athlete requests throw before query.
 */
export async function listObservationsDeniedAcrossAthletes(
  _db: DbExecutor,
  access: GraphAccessContext,
  otherAthleteId: string,
): Promise<never> {
  assertSameAthlete(otherAthleteId, access.authorizedAthleteId);
  throw new Error("unreachable");
}

export async function createObservation(
  db: DbExecutor,
  access: GraphAccessContext,
  rawInput: unknown,
) {
  const validated = validateObservationInput(rawInput);
  if (!validated.ok) {
    throw new Error(`Invalid observation: ${validated.errors.join("; ")}`);
  }
  const input: ObservationInput = validated.data;
  assertSameAthlete(input.athleteId, access.authorizedAthleteId);

  const [row] = await db
    .insert(athleteObservations)
    .values({
      athleteId: input.athleteId,
      attributeDefinitionId: input.attributeDefinitionId,
      domain: input.domain,
      visibility: input.visibility,
      source: input.source,
      sourceSystem: input.sourceSystem ?? null,
      valueNumber: input.valueNumber ?? null,
      valueText: input.valueText ?? null,
      valueBoolean: input.valueBoolean ?? null,
      valueOrdinal: input.valueOrdinal ?? null,
      valueJson: input.valueJson ?? null,
      unit: input.unit ?? null,
      observedAt: input.observedAt,
      recordedByUserId: input.recordedByUserId ?? null,
      recordedByLabel: input.recordedByLabel ?? null,
      evidenceId: input.evidenceId ?? null,
      confidenceScore: input.confidenceScore ?? null,
      interpretation: input.interpretation ?? null,
      recommendedAction: input.recommendedAction ?? null,
      actionOwner: input.actionOwner ?? null,
      actionOwnerUserId: input.actionOwnerUserId ?? null,
      recommendedAutopilotActionId: input.recommendedAutopilotActionId ?? null,
      reviewAt: input.reviewAt ?? null,
      notes: input.notes ?? null,
      metadata: input.metadata ?? {},
    })
    .returning();

  await writeGraphAuditEvent(db, {
    athleteId: input.athleteId,
    actorUserId: access.actorUserId ?? input.recordedByUserId,
    actorLabel: access.actorLabel ?? input.recordedByLabel ?? input.sourceSystem,
    action: "create",
    entityType: "athlete_observations",
    entityId: row!.id,
    visibilityAfter: input.visibility,
    summary: `Created observation in ${input.domain}`,
    afterJson: {
      domain: input.domain,
      visibility: input.visibility,
      attributeDefinitionId: input.attributeDefinitionId,
    },
  });

  return row!;
}

export async function changeObservationVisibility(
  db: DbExecutor,
  access: GraphAccessContext,
  observationId: string,
  nextVisibility: AthleteDataVisibility,
) {
  const [existing] = await db
    .select()
    .from(athleteObservations)
    .where(eq(athleteObservations.id, observationId))
    .limit(1);
  if (!existing) throw new Error("Observation not found");
  assertSameAthlete(existing.athleteId, access.authorizedAthleteId);

  const [updated] = await db
    .update(athleteObservations)
    .set({ visibility: nextVisibility, updatedAt: new Date() })
    .where(eq(athleteObservations.id, observationId))
    .returning();

  await writeGraphAuditEvent(db, {
    athleteId: existing.athleteId,
    actorUserId: access.actorUserId,
    actorLabel: access.actorLabel ?? "operator",
    action: "visibility_change",
    entityType: "athlete_observations",
    entityId: observationId,
    visibilityBefore: existing.visibility,
    visibilityAfter: nextVisibility,
    summary: `Visibility ${existing.visibility} → ${nextVisibility}`,
  });

  return updated!;
}

export async function listBarriersForAthlete(
  db: DbExecutor,
  access: GraphAccessContext,
  options?: { domain?: AthleteGraphDomain },
) {
  const scopes = allowedScopes(access);
  if (scopes.length === 0) return [];

  const conditions = [
    eq(athleteDomainBarriers.athleteId, access.authorizedAthleteId),
    inArray(athleteDomainBarriers.visibility, [...scopes]),
    isNull(athleteDomainBarriers.archivedAt),
  ];
  if (options?.domain) {
    conditions.push(eq(athleteDomainBarriers.domain, options.domain));
  }

  return db
    .select()
    .from(athleteDomainBarriers)
    .where(and(...conditions))
    .orderBy(desc(athleteDomainBarriers.createdAt));
}

export async function createBarrier(
  db: DbExecutor,
  access: GraphAccessContext,
  input: {
    athleteId: string;
    domain: AthleteGraphDomain;
    title: string;
    description?: string | null;
    visibility: AthleteDataVisibility;
    goalId?: string | null;
  },
) {
  assertSameAthlete(input.athleteId, access.authorizedAthleteId);
  const [row] = await db
    .insert(athleteDomainBarriers)
    .values({
      athleteId: input.athleteId,
      domain: input.domain,
      title: input.title,
      description: input.description ?? null,
      visibility: input.visibility,
      goalId: input.goalId ?? null,
      metadata: { kind: "domain_barrier", not_commitment_evidence: true },
    })
    .returning();

  await writeGraphAuditEvent(db, {
    athleteId: input.athleteId,
    actorUserId: access.actorUserId,
    actorLabel: access.actorLabel ?? "system",
    action: "create",
    entityType: "athlete_domain_barriers",
    entityId: row!.id,
    visibilityAfter: input.visibility,
    summary: `Created barrier: ${input.title}`,
  });

  return row!;
}

export async function listTrendsForAthlete(
  db: DbExecutor,
  access: GraphAccessContext,
  options?: { domain?: AthleteGraphDomain },
) {
  const scopes = allowedScopes(access);
  if (scopes.length === 0) return [];

  const conditions = [
    eq(athleteDomainTrends.athleteId, access.authorizedAthleteId),
    inArray(athleteDomainTrends.visibility, [...scopes]),
  ];
  if (options?.domain) {
    conditions.push(eq(athleteDomainTrends.domain, options.domain));
  }

  return db
    .select()
    .from(athleteDomainTrends)
    .where(and(...conditions))
    .orderBy(desc(athleteDomainTrends.computedAt));
}

export async function listEvidenceForAthlete(
  db: DbExecutor,
  access: GraphAccessContext,
  options?: { domain?: AthleteGraphDomain; includeArchived?: boolean },
) {
  const scopes = allowedScopes(access);
  if (scopes.length === 0) return [];

  const conditions = [
    eq(athleteGraphEvidence.athleteId, access.authorizedAthleteId),
    inArray(athleteGraphEvidence.visibility, [...scopes]),
  ];
  if (!options?.includeArchived) {
    conditions.push(isNull(athleteGraphEvidence.archivedAt));
  }
  if (options?.domain) {
    conditions.push(eq(athleteGraphEvidence.domain, options.domain));
  }

  return db
    .select()
    .from(athleteGraphEvidence)
    .where(and(...conditions))
    .orderBy(desc(athleteGraphEvidence.createdAt));
}

export async function listShareSafeEvidenceForPassport(
  db: DbExecutor,
  authorizedAthleteId: string,
) {
  const rows = await db
    .select()
    .from(athleteGraphEvidence)
    .where(
      and(
        eq(athleteGraphEvidence.athleteId, authorizedAthleteId),
        eq(athleteGraphEvidence.visibility, "share_safe_passport"),
        isNull(athleteGraphEvidence.archivedAt),
      ),
    );

  const candidates: PassportShareCandidate[] = rows.map((row) => ({
    id: row.id,
    athleteId: row.athleteId,
    visibility: row.visibility,
    approvalStatus: row.approvalStatus,
    archivedAt: row.archivedAt,
    title: row.title,
    summary: row.summary,
  }));

  return filterPassportShareSafe(candidates, authorizedAthleteId).filter(
    isPassportShareSafe,
  );
}

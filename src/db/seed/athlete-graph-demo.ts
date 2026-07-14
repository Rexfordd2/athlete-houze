import type { DbClient } from "@/db/client";
import {
  athleteDomainBarriers,
  athleteDomainTrends,
  athleteGraphEvidence,
  athleteObservations,
  type AthleteGraphDomain,
} from "@/db/schema/athlete-graph";
import { writeGraphAuditEvent } from "@/lib/athlete-graph/audit";
import { DEMO_ATHLETE_ID } from "@/lib/constants";

/**
 * Demo-only progressive graph fixtures.
 * Never call against production. Guarded by APP_ENV / explicit allow flag.
 */
export function assertDemoGraphSeedAllowed(): void {
  const appEnv = process.env.APP_ENV ?? process.env.NODE_ENV ?? "development";
  const allow =
    process.env.ALLOW_DEMO_GRAPH_SEED === "1" ||
    appEnv === "development" ||
    appEnv === "test" ||
    appEnv === "demo";
  if (appEnv === "production" && process.env.ALLOW_DEMO_GRAPH_SEED !== "1") {
    throw new Error(
      "Demo Athlete Graph seed is blocked in production (set ALLOW_DEMO_GRAPH_SEED only on disposable DBs)",
    );
  }
  if (!allow) {
    throw new Error("Demo Athlete Graph seed is not allowed in this environment");
  }
}

const DEMO_ATTR = {
  vertical: "a1000001-0001-4000-8000-000000000003",
  cut: "a1000001-0001-4000-8000-000000000011",
  preSnap: "a1000001-0001-4000-8000-000000000021",
  route: "a1000001-0001-4000-8000-000000000031",
  sleep: "a1000001-0001-4000-8000-000000000041",
  habit: "a1000001-0001-4000-8000-000000000051",
  gpa: "a1000001-0001-4000-8000-000000000061",
  proof: "a1000001-0001-4000-8000-000000000071",
} as const;

export async function seedDemoAthleteGraph(
  db: DbClient,
  athleteId: string = DEMO_ATHLETE_ID,
) {
  assertDemoGraphSeedAllowed();

  const now = new Date();
  const daysAgo = (n: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() - n);
    return d;
  };

  const [evidence] = await db
    .insert(athleteGraphEvidence)
    .values({
      athleteId,
      domain: "physical_capacity",
      visibility: "support_team",
      kind: "metric",
      title: "Demo vertical session log",
      summary: "Labeled demo evidence — not live production metrics",
      confidenceScore: 0.75,
      approvalStatus: "draft",
      recordedByLabel: "demo_seed",
      metadata: { demo: true, label: "demo_fixture" },
    })
    .returning();

  const observationSeeds: Array<{
    domain: AthleteGraphDomain;
    attributeDefinitionId: string;
    visibility:
      | "support_team"
      | "coach_relevant"
      | "athlete_and_guardian"
      | "share_safe_passport";
    valueNumber?: number;
    valueText?: string;
    valueOrdinal?: number;
    valueBoolean?: boolean;
    unit?: string;
    observedAt: Date;
  }> = [
    {
      domain: "physical_capacity",
      attributeDefinitionId: DEMO_ATTR.vertical,
      visibility: "support_team",
      valueNumber: 32.5,
      unit: "in",
      observedAt: daysAgo(14),
    },
    {
      domain: "physical_capacity",
      attributeDefinitionId: DEMO_ATTR.vertical,
      visibility: "support_team",
      valueNumber: 33,
      unit: "in",
      observedAt: daysAgo(2),
    },
    {
      domain: "movement_quality",
      attributeDefinitionId: DEMO_ATTR.cut,
      visibility: "coach_relevant",
      valueText: "Demo: sharper plant on outside cuts",
      observedAt: daysAgo(7),
    },
    {
      domain: "game_processing",
      attributeDefinitionId: DEMO_ATTR.preSnap,
      visibility: "coach_relevant",
      valueText: "Demo: identifies soft coverage earlier",
      observedAt: daysAgo(5),
    },
    {
      domain: "sport_skill_iq",
      attributeDefinitionId: DEMO_ATTR.route,
      visibility: "coach_relevant",
      valueText: "Demo: stem timing improving on dig",
      observedAt: daysAgo(4),
    },
    {
      domain: "recovery_availability",
      attributeDefinitionId: DEMO_ATTR.sleep,
      visibility: "support_team",
      valueNumber: 7.5,
      unit: "h",
      observedAt: daysAgo(1),
    },
    {
      domain: "mindset_behavior",
      attributeDefinitionId: DEMO_ATTR.habit,
      visibility: "athlete_and_guardian",
      valueOrdinal: 4,
      observedAt: daysAgo(3),
    },
    {
      domain: "academic_life_stability",
      attributeDefinitionId: DEMO_ATTR.gpa,
      visibility: "athlete_and_guardian",
      valueOrdinal: 2,
      observedAt: daysAgo(10),
    },
    {
      domain: "opportunity_identity",
      attributeDefinitionId: DEMO_ATTR.proof,
      visibility: "support_team",
      valueBoolean: true,
      observedAt: daysAgo(1),
    },
  ];

  const insertedObservations = await db
    .insert(athleteObservations)
    .values(
      observationSeeds.map((seed) => ({
        athleteId,
        attributeDefinitionId: seed.attributeDefinitionId,
        domain: seed.domain,
        visibility: seed.visibility,
        source: "imported" as const,
        sourceSystem: "demo_seed",
        valueNumber: seed.valueNumber ?? null,
        valueText: seed.valueText ?? null,
        valueBoolean: seed.valueBoolean ?? null,
        valueOrdinal: seed.valueOrdinal ?? null,
        unit: seed.unit ?? null,
        observedAt: seed.observedAt,
        recordedByLabel: "demo_seed",
        evidenceId:
          seed.domain === "physical_capacity" ? evidence!.id : null,
        confidenceScore: 0.7,
        interpretation: "Demo interpretation — labeled fixture data",
        recommendedAction: "Demo: continue weekly measurement",
        actionOwner: "demo_athlete",
        reviewAt: daysAgo(0),
        metadata: { demo: true, label: "demo_fixture" },
      })),
    )
    .returning();

  await db.insert(athleteDomainBarriers).values({
    athleteId,
    domain: "academic_life_stability",
    visibility: "athlete_and_guardian",
    title: "Demo: transcript request pending",
    description: "Labeled demo barrier — not commitment evidence",
    status: "open",
    metadata: {
      demo: true,
      label: "demo_fixture",
      not_commitment_evidence: true,
    },
  });

  const verticalPoints = insertedObservations.filter(
    (o) => o.attributeDefinitionId === DEMO_ATTR.vertical,
  );
  if (verticalPoints.length >= 2) {
    await db.insert(athleteDomainTrends).values({
      athleteId,
      domain: "physical_capacity",
      attributeDefinitionId: DEMO_ATTR.vertical,
      attributeKey: "vertical_jump_in",
      visibility: "support_team",
      window: "28d",
      windowStart: daysAgo(28),
      windowEnd: now,
      direction: "up",
      scoreDelta: 0.5,
      sampleCount: verticalPoints.length,
      inputsJson: {
        observationIds: verticalPoints.map((p) => p.id),
        demo: true,
      },
      computedAt: now,
      computedByLabel: "demo_seed",
      metadata: { demo: true, label: "demo_fixture" },
    });
  }

  await writeGraphAuditEvent(db, {
    athleteId,
    actorLabel: "demo_seed",
    action: "seed_import",
    entityType: "athlete_observations",
    entityId: athleteId,
    summary: "Seeded demo-only Athlete Graph progressive fixtures",
    metadata: { demo: true, label: "demo_fixture" },
  });

  return {
    athleteId,
    observationCount: insertedObservations.length,
    evidenceId: evidence!.id,
    demo: true as const,
  };
}

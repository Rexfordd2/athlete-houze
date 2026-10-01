import { desc, eq } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import { athleteGraphSnapshots } from "@/db/schema";
import { buildAthleteContext } from "./build-athlete-context";
import { computeMomentumScores } from "./compute-momentum-scores";
import type { MomentumScores } from "./types";

export interface GraphSnapshotResult {
  snapshotId: string;
  momentum: MomentumScores;
  previousMomentum?: MomentumScores;
}

function serializeGraphSubset(
  context: Awaited<ReturnType<typeof buildAthleteContext>>,
): Record<string, unknown> {
  return {
    athleteId: context.athlete.id,
    displayName: context.displayName,
    archetype: context.archetype,
    weaknesses: context.weaknesses,
    strengths: context.strengths,
    trainingSessionCount: context.performance.trainingSessions.length,
    contentAssetCount: context.content.assets.length,
    outreachCount: context.recruiting.outreach.length,
    campaignCount: context.brandOpportunity.campaigns.length,
    alumniCreditTotal: context.brandOpportunity.alumniCredits.reduce(
      (s, c) => s + c.creditAmount,
      0,
    ),
  };
}

export async function createGraphSnapshot(
  db: DbExecutor,
  athleteId: string,
): Promise<GraphSnapshotResult> {
  const [previous] = await db
    .select()
    .from(athleteGraphSnapshots)
    .where(eq(athleteGraphSnapshots.athleteId, athleteId))
    .orderBy(desc(athleteGraphSnapshots.createdAt))
    .limit(1);

  const context = await buildAthleteContext(db, athleteId);
  const momentum = computeMomentumScores(context);

  const previousMomentum: MomentumScores | undefined = previous
    ? {
        performance: {
          score: previous.performanceMomentum ?? 0,
          status: "building",
          explanation: "",
          topSignals: [],
          nextBestAction: "",
        },
        content: {
          score: previous.contentMomentum ?? 0,
          status: "building",
          explanation: "",
          topSignals: [],
          nextBestAction: "",
        },
        audience: {
          score: previous.audienceMomentum ?? 0,
          status: "building",
          explanation: "",
          topSignals: [],
          nextBestAction: "",
        },
        recruiting: {
          score: previous.recruitingMomentum ?? 0,
          status: "building",
          explanation: "",
          topSignals: [],
          nextBestAction: "",
        },
        opportunity: {
          score: previous.opportunityMomentum ?? 0,
          status: "building",
          explanation: "",
          topSignals: [],
          nextBestAction: "",
        },
      }
    : undefined;

  const [row] = await db
    .insert(athleteGraphSnapshots)
    .values({
      athleteId,
      graphJson: serializeGraphSubset(context),
      performanceMomentum: momentum.performance.score,
      contentMomentum: momentum.content.score,
      audienceMomentum: momentum.audience.score,
      recruitingMomentum: momentum.recruiting.score,
      opportunityMomentum: momentum.opportunity.score,
      snapshotVersion: (previous?.snapshotVersion ?? 0) + 1,
    })
    .returning({ id: athleteGraphSnapshots.id });

  if (!row?.id) {
    throw new Error("Failed to create graph snapshot");
  }

  return {
    snapshotId: row.id,
    momentum,
    previousMomentum,
  };
}

export function computeScoreDeltas(
  current: MomentumScores,
  previous?: MomentumScores,
): Record<keyof MomentumScores, number> {
  const keys = [
    "performance",
    "content",
    "audience",
    "recruiting",
    "opportunity",
  ] as const;
  return Object.fromEntries(
    keys.map((key) => [
      key,
      previous ? current[key].score - previous[key].score : 0,
    ]),
  ) as Record<keyof MomentumScores, number>;
}

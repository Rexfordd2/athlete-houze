import { count, desc, eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  agentRuns,
  athleteGraphSnapshots,
  athletes,
  autopilotActions,
  autopilotPlans,
} from "@/db/schema";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { getAIProviderConfig } from "@/lib/ai/provider";
import {
  isProduction,
  redactEnvStatusForClient,
  redactProductionError,
} from "@/lib/dev/mvp-guards";

const REQUIRED_ENV = ["DATABASE_URL"] as const;

export interface HealthCheckResult {
  databaseConnected: boolean;
  seededAthleteExists: boolean;
  athleteCount: number;
  agentRunCount: number;
  planCount: number;
  actionCount: number;
  lastGraphSnapshotAt: string | null;
  environmentMode: string;
  missingRequiredEnvVars: string[];
  aiProvider: string;
  openaiConfigured: boolean;
  error?: string;
}

export async function runHealthCheck(db: DbClient): Promise<HealthCheckResult> {
  const missingRequiredEnvVars = redactEnvStatusForClient({
    missing: REQUIRED_ENV.filter((key) => !process.env[key]),
  });

  try {
    const [athleteTotal] = await db.select({ value: count() }).from(athletes);
    const [runTotal] = await db.select({ value: count() }).from(agentRuns);
    const [planTotal] = await db.select({ value: count() }).from(autopilotPlans);
    const [actionTotal] = await db.select({ value: count() }).from(autopilotActions);

    const aiConfig = getAIProviderConfig();

    const [seedAthlete] = await db
      .select({ id: athletes.id })
      .from(athletes)
      .where(eq(athletes.id, DEMO_ATHLETE_ID))
      .limit(1);

    const [snapshot] = await db
      .select({ createdAt: athleteGraphSnapshots.createdAt })
      .from(athleteGraphSnapshots)
      .orderBy(desc(athleteGraphSnapshots.createdAt))
      .limit(1);

    return {
      databaseConnected: true,
      seededAthleteExists: Boolean(seedAthlete),
      athleteCount: athleteTotal?.value ?? 0,
      agentRunCount: runTotal?.value ?? 0,
      planCount: planTotal?.value ?? 0,
      actionCount: actionTotal?.value ?? 0,
      lastGraphSnapshotAt: snapshot?.createdAt?.toISOString() ?? null,
      environmentMode: process.env.NODE_ENV ?? "development",
      missingRequiredEnvVars,
      aiProvider: aiConfig.activeProvider,
      openaiConfigured: aiConfig.openaiConfigured,
    };
  } catch (err) {
    return {
      databaseConnected: false,
      seededAthleteExists: false,
      athleteCount: 0,
      agentRunCount: 0,
      planCount: 0,
      actionCount: 0,
      lastGraphSnapshotAt: null,
      environmentMode: process.env.NODE_ENV ?? "development",
      missingRequiredEnvVars,
      aiProvider: "unknown",
      openaiConfigured: false,
      error: redactProductionError(err, "Health check failed"),
    };
  }
}

export function formatMissingEnvLabel(missing: string[]): string {
  if (missing.length === 0) {
    return "none";
  }
  if (isProduction()) {
    return `${missing.length} missing (redacted)`;
  }
  return missing.join(", ");
}

import { and, eq } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import {
  appReports,
  athleteExternalIdentities,
  athleteGraphEvidence,
  gamespeedScores,
} from "@/db/schema";
import { isPassportShareSafe } from "@/lib/athlete-graph/passport-allowlist";

const SOURCE_ENTITY_TYPE = "app_report";
const HONEST_SOURCE_LABEL = "GameSpeed practice round (app-recorded, not verified football performance)";

function asFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function roundMetrics(payload: Record<string, unknown>): {
  score: number | null;
  misses: number | null;
  accuracy: number | null;
  bestStreak: number | null;
  clientRoundId: string | null;
  mode: string | null;
  sport: string | null;
} {
  const metrics =
    payload.metrics && typeof payload.metrics === "object"
      ? (payload.metrics as Record<string, unknown>)
      : {};
  const attributes =
    payload.attributes && typeof payload.attributes === "object"
      ? (payload.attributes as Record<string, unknown>)
      : {};
  return {
    score: asFiniteNumber(metrics.score),
    misses: asFiniteNumber(metrics.misses),
    accuracy: asFiniteNumber(metrics.accuracy),
    bestStreak: asFiniteNumber(metrics.best_streak),
    clientRoundId:
      typeof attributes.client_round_id === "string"
        ? attributes.client_round_id
        : null,
    mode: typeof attributes.mode === "string" ? attributes.mode : null,
    sport: typeof attributes.sport === "string" ? attributes.sport : null,
  };
}

/**
 * Persist private-by-default Graph evidence for a linked GameSpeed round.
 * Does not invent acceleration/agility/separation scores. Passport stays
 * excluded until the athlete explicitly approves the evidence row.
 */
export async function persistLinkedGamespeedEvidence(
  db: DbExecutor,
  input: {
    reportId: string;
    athleteId: string;
    eventId: string;
    occurredAt: Date;
    payload: Record<string, unknown>;
    units: Record<string, string>;
  },
): Promise<{ evidenceId: string; scoreId: string | null }> {
  const metrics = roundMetrics(input.payload);
  const score = metrics.score;
  const summaryParts = [
    metrics.mode ? `Mode ${metrics.mode}` : null,
    score != null ? `score ${score}` : null,
    metrics.accuracy != null
      ? `accuracy ${metrics.accuracy}${input.units.accuracy === "percent" ? "%" : ""}`
      : null,
    metrics.misses != null ? `${metrics.misses} misses` : null,
  ].filter(Boolean);

  const existingEvidence = await db
    .select({ id: athleteGraphEvidence.id })
    .from(athleteGraphEvidence)
    .where(
      and(
        eq(athleteGraphEvidence.sourceEntityType, SOURCE_ENTITY_TYPE),
        eq(athleteGraphEvidence.sourceEntityId, input.reportId),
      ),
    )
    .limit(1);

  let evidenceId = existingEvidence[0]?.id ?? null;
  if (!evidenceId) {
    const [inserted] = await db
      .insert(athleteGraphEvidence)
      .values({
        athleteId: input.athleteId,
        domain: "physical_capacity",
        visibility: "athlete_private",
        kind: "metric",
        title: HONEST_SOURCE_LABEL,
        summary: summaryParts.join(" · ") || "Saved GameSpeed round",
        confidenceScore: 0.7,
        approvalStatus: "draft",
        recordedByLabel: "GameSpeed",
        sourceEntityType: SOURCE_ENTITY_TYPE,
        sourceEntityId: input.reportId,
        metadata: {
          sourceApp: "gamespeed",
          eventId: input.eventId,
          clientRoundId: metrics.clientRoundId,
          units: input.units,
          metrics: {
            score: metrics.score,
            misses: metrics.misses,
            accuracy: metrics.accuracy,
            best_streak: metrics.bestStreak,
          },
          mode: metrics.mode,
          sport: metrics.sport,
        },
      })
      .returning();
    evidenceId = inserted?.id ?? null;
  }

  let scoreId: string | null = null;
  if (score != null && evidenceId) {
    const existingScore = await db
      .select({ id: gamespeedScores.id })
      .from(gamespeedScores)
      .where(
        and(
          eq(gamespeedScores.athleteId, input.athleteId),
          eq(gamespeedScores.recordedAt, input.occurredAt),
        ),
      )
      .limit(1);
    if (existingScore[0]) {
      scoreId = existingScore[0].id;
    } else {
      const [insertedScore] = await db
        .insert(gamespeedScores)
        .values({
          athleteId: input.athleteId,
          overallScore: score,
          accelerationScore: null,
          agilityScore: null,
          separationScore: null,
          recordedAt: input.occurredAt,
        })
        .returning();
      scoreId = insertedScore?.id ?? null;
    }
  }

  await db
    .update(athleteExternalIdentities)
    .set({
      lastSyncAt: input.occurredAt,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(athleteExternalIdentities.athleteId, input.athleteId),
        eq(athleteExternalIdentities.sourceApp, "gamespeed"),
        eq(athleteExternalIdentities.status, "linked"),
      ),
    );

  return { evidenceId: evidenceId ?? input.reportId, scoreId };
}

export async function setGamespeedEvidencePassportApproval(
  db: DbExecutor,
  input: {
    athleteId: string;
    evidenceId: string;
    approve: boolean;
  },
): Promise<
  | { ok: true; visibility: string; approvalStatus: string; passportEligible: boolean }
  | { ok: false; errorCode: "NOT_FOUND" | "NOT_GAMESPEED" }
> {
  const [row] = await db
    .select()
    .from(athleteGraphEvidence)
    .where(
      and(
        eq(athleteGraphEvidence.id, input.evidenceId),
        eq(athleteGraphEvidence.athleteId, input.athleteId),
      ),
    )
    .limit(1);

  if (!row) {
    return { ok: false, errorCode: "NOT_FOUND" };
  }
  const meta = (row.metadata ?? {}) as { sourceApp?: string };
  if (meta.sourceApp !== "gamespeed" && row.recordedByLabel !== "GameSpeed") {
    return { ok: false, errorCode: "NOT_GAMESPEED" };
  }

  const visibility = input.approve ? "share_safe_passport" : "athlete_private";
  const approvalStatus = input.approve ? "approved" : "draft";
  const sharingScope = input.approve ? "share_safe" : "internal";

  await db
    .update(athleteGraphEvidence)
    .set({
      visibility,
      approvalStatus,
      updatedAt: new Date(),
    })
    .where(eq(athleteGraphEvidence.id, row.id));

  if (row.sourceEntityType === SOURCE_ENTITY_TYPE && row.sourceEntityId) {
    const [report] = await db
      .select()
      .from(appReports)
      .where(eq(appReports.id, row.sourceEntityId))
      .limit(1);
    if (report) {
      const consent = {
        ...(report.consent ?? {}),
        sharingScope,
        athleteConsent: true,
      };
      await db
        .update(appReports)
        .set({ consent })
        .where(eq(appReports.id, report.id));
    }
  }

  const passportEligible = isPassportShareSafe({
    visibility,
    approvalStatus,
    archivedAt: null,
  });
  return { ok: true, visibility, approvalStatus, passportEligible };
}

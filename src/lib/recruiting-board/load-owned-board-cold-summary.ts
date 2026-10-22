import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";
import {
  __shouldUseNeonServerlessForTests,
  getDb,
  getWorkerNeonSql,
} from "@/db/client";
import {
  recruitingBoardSessions,
  recruitingBoardTargets,
} from "@/db/schema/recruiting-board";
import type {
  MissingProofItem,
  RecruitingJobStage,
  RecruitingJobStatus,
  RecruitingTarget,
  TargetStatusMap,
  TargetWorkflowStatus,
} from "./types";
import { parseStoredCount } from "./client-eligibility-pathway";
import { mergeMissingPublicLinkProof } from "./proof-readiness";

/** Soft cap for cold first-paint Best 25 rows. */
export const OWNED_BOARD_COLD_BEST25_LIMIT = 25;

export type OwnedBoardColdSummary = {
  sessionId: string;
  status: RecruitingJobStatus;
  stage: RecruitingJobStage;
  isDevDemo: boolean;
  publicError: string | null;
  draftCount: number;
  best25Targets: RecruitingTarget[];
  missingProof: MissingProofItem[];
  targetStatuses: TargetStatusMap;
  eligibilityNote?: string | null;
  verifiedRecommendationCount?: number | null;
  withheldCount?: number | null;
  pathwayBest25Count?: number | null;
  pathwayAdditionalCount?: number | null;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function parseStage(value: unknown): RecruitingJobStage {
  return typeof value === "string" ? (value as RecruitingJobStage) : "queued";
}

function parseStatus(value: unknown): RecruitingJobStatus {
  if (
    value === "pending" ||
    value === "running" ||
    value === "completed" ||
    value === "completed_empty" ||
    value === "failed"
  ) {
    return value;
  }
  return "pending";
}

function parseDraftCount(outputCountsJson: unknown): number {
  const record = asRecord(outputCountsJson);
  return typeof record?.drafts === "number" ? record.drafts : 0;
}

function workflowFromRow(status: string): TargetWorkflowStatus {
  if (
    status === "new" ||
    status === "needs_review" ||
    status === "source_verified" ||
    status === "draft_ready" ||
    status === "contacted_manually" ||
    status === "follow_up_needed" ||
    status === "replied" ||
    status === "not_a_fit" ||
    status === "do_not_use"
  ) {
    return status;
  }
  if (status === "verified") return "source_verified";
  return "new";
}

/**
 * Map a persisted target row without importing the heavy session-db-mapper graph.
 * Preserves row order; does not re-rank.
 */
export function coldTargetRowToRecruitingTarget(row: {
  id: string;
  rank: number;
  organizationName: string;
  level: string;
  sourceUrl: string;
  fitReason: string;
  warningFlagsJson: unknown;
  status: string;
  rawSafeJson: unknown;
}): RecruitingTarget {
  const raw = asRecord(row.rawSafeJson) ?? {};
  const reviewFlags = Array.isArray(row.warningFlagsJson)
    ? (row.warningFlagsJson as RecruitingTarget["reviewFlags"])
    : Array.isArray(raw.reviewFlags)
      ? (raw.reviewFlags as RecruitingTarget["reviewFlags"])
      : [];

  return {
    ...(raw as unknown as RecruitingTarget),
    id: row.id,
    organizationName: row.organizationName,
    opportunityLevel: row.level,
    bestContactUrl: row.sourceUrl,
    fitReason: row.fitReason,
    targetRank: row.rank,
    reviewFlags,
  };
}

function mapTargetStatuses(
  rows: Array<{ id: string; status: string }>,
): TargetStatusMap {
  const map: TargetStatusMap = {};
  const updatedAt = new Date(0).toISOString();
  for (const row of rows) {
    map[row.id] = {
      targetId: row.id,
      status: workflowFromRow(row.status),
      updatedAt,
    };
  }
  return map;
}

async function loadSlimSessionCold(sessionId: string) {
  if (__shouldUseNeonServerlessForTests()) {
    const sql = getWorkerNeonSql();
    const rows = (await sql`
      select
        id,
        status,
        source_type,
        engine_public_error,
        error_public,
        output_counts_json,
        package_summary_json->>'stage' as stage,
        package_summary_json->'pathwaySummary'->>'eligibilityNote' as eligibility_note,
        package_summary_json->'pathwaySummary'->>'verifiedRecommendationCount' as verified_recommendation_count,
        package_summary_json->'pathwaySummary'->>'withheldCount' as withheld_count,
        package_summary_json->'pathwaySummary'->>'best25Count' as pathway_best25_count,
        package_summary_json->'pathwaySummary'->>'additional75Count' as pathway_additional_count,
        intake_snapshot_json->>'filmLinkOptional' as film_link_optional,
        intake_snapshot_json->>'profileLinkOptional' as profile_link_optional
      from recruiting_board_sessions
      where id = ${sessionId}
      limit 1
    `) as Array<Record<string, unknown>>;
    const row = rows[0];
    if (!row?.id) return null;
    return {
      id: String(row.id),
      status: String(row.status ?? "pending"),
      sourceType: row.source_type == null ? null : String(row.source_type),
      enginePublicError:
        row.engine_public_error == null ? null : String(row.engine_public_error),
      errorPublic: row.error_public == null ? null : String(row.error_public),
      outputCountsJson: row.output_counts_json,
      stage: row.stage == null ? null : String(row.stage),
      filmLinkOptional:
        row.film_link_optional == null ? null : String(row.film_link_optional),
      profileLinkOptional:
        row.profile_link_optional == null ? null : String(row.profile_link_optional),
      eligibilityNote:
        row.eligibility_note == null ? null : String(row.eligibility_note),
      verifiedRecommendationCount: parseStoredCount(row.verified_recommendation_count),
      withheldCount: parseStoredCount(row.withheld_count),
      pathwayBest25Count: parseStoredCount(row.pathway_best25_count),
      pathwayAdditionalCount: parseStoredCount(row.pathway_additional_count),
    };
  }

  const [row] = await getDb()
    .select({
      id: recruitingBoardSessions.id,
      status: recruitingBoardSessions.status,
      sourceType: recruitingBoardSessions.sourceType,
      enginePublicError: recruitingBoardSessions.enginePublicError,
      errorPublic: recruitingBoardSessions.errorPublic,
      outputCountsJson: recruitingBoardSessions.outputCountsJson,
      stage: sql<string | null>`${recruitingBoardSessions.packageSummaryJson}->>'stage'`,
      eligibilityNote: sql<string | null>`${recruitingBoardSessions.packageSummaryJson}->'pathwaySummary'->>'eligibilityNote'`,
      verifiedRecommendationCount: sql<string | null>`${recruitingBoardSessions.packageSummaryJson}->'pathwaySummary'->>'verifiedRecommendationCount'`,
      withheldCount: sql<string | null>`${recruitingBoardSessions.packageSummaryJson}->'pathwaySummary'->>'withheldCount'`,
      pathwayBest25Count: sql<string | null>`${recruitingBoardSessions.packageSummaryJson}->'pathwaySummary'->>'best25Count'`,
      pathwayAdditionalCount: sql<string | null>`${recruitingBoardSessions.packageSummaryJson}->'pathwaySummary'->>'additional75Count'`,
      filmLinkOptional: sql<string | null>`${recruitingBoardSessions.intakeSnapshotJson}->>'filmLinkOptional'`,
      profileLinkOptional: sql<string | null>`${recruitingBoardSessions.intakeSnapshotJson}->>'profileLinkOptional'`,
    })
    .from(recruitingBoardSessions)
    .where(eq(recruitingBoardSessions.id, sessionId))
    .limit(1);
  if (!row) return null;
  return {
    id: row.id,
    status: row.status,
    sourceType: row.sourceType,
    enginePublicError: row.enginePublicError,
    errorPublic: row.errorPublic,
    outputCountsJson: row.outputCountsJson,
    stage: row.stage,
    filmLinkOptional: row.filmLinkOptional,
    profileLinkOptional: row.profileLinkOptional,
    eligibilityNote: row.eligibilityNote,
    verifiedRecommendationCount: parseStoredCount(row.verifiedRecommendationCount),
    withheldCount: parseStoredCount(row.withheldCount),
    pathwayBest25Count: parseStoredCount(row.pathwayBest25Count),
    pathwayAdditionalCount: parseStoredCount(row.pathwayAdditionalCount),
  };
}

async function loadBest25Cold(sessionId: string) {
  if (__shouldUseNeonServerlessForTests()) {
    const sql = getWorkerNeonSql();
    const rows = (await sql`
      select
        id,
        rank,
        organization_name,
        level,
        source_url,
        fit_reason,
        warning_flags_json,
        status,
        raw_safe_json
      from recruiting_board_targets
      where session_id = ${sessionId}
        and board_type = 'best_25'
      order by rank asc
      limit ${OWNED_BOARD_COLD_BEST25_LIMIT}
    `) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      id: String(row.id),
      rank: Number(row.rank),
      organizationName: String(row.organization_name ?? ""),
      level: String(row.level ?? ""),
      sourceUrl: String(row.source_url ?? ""),
      fitReason: String(row.fit_reason ?? ""),
      warningFlagsJson: row.warning_flags_json,
      status: String(row.status ?? "new"),
      rawSafeJson: row.raw_safe_json,
    }));
  }

  const rows = await getDb()
    .select({
      id: recruitingBoardTargets.id,
      rank: recruitingBoardTargets.rank,
      organizationName: recruitingBoardTargets.organizationName,
      level: recruitingBoardTargets.level,
      sourceUrl: recruitingBoardTargets.sourceUrl,
      fitReason: recruitingBoardTargets.fitReason,
      warningFlagsJson: recruitingBoardTargets.warningFlagsJson,
      status: recruitingBoardTargets.status,
      rawSafeJson: recruitingBoardTargets.rawSafeJson,
    })
    .from(recruitingBoardTargets)
    .where(
      and(
        eq(recruitingBoardTargets.sessionId, sessionId),
        eq(recruitingBoardTargets.boardType, "best_25"),
      ),
    )
    .orderBy(asc(recruitingBoardTargets.rank))
    .limit(OWNED_BOARD_COLD_BEST25_LIMIT);

  return rows.map((row) => ({
    id: row.id,
    rank: row.rank,
    organizationName: row.organizationName,
    level: row.level,
    sourceUrl: row.sourceUrl,
    fitReason: row.fitReason,
    warningFlagsJson: row.warningFlagsJson,
    status: row.status,
    rawSafeJson: row.rawSafeJson,
  }));
}

/**
 * Board-surface-only cold projection: slim session + ≤25 Best targets.
 * No proof gaps, verifications, drafts, weekly plans, or full package JSON.
 * The stored eligibility note is a scalar projection so a shorter board can explain itself.
 */
export async function loadOwnedBoardColdSummary(
  sessionId: string,
): Promise<OwnedBoardColdSummary | null> {
  const id = sessionId?.trim();
  if (!id) return null;

  const session = await loadSlimSessionCold(id);
  if (!session) return null;

  const rows = await loadBest25Cold(id);
  const best25Targets = rows.map(coldTargetRowToRecruitingTarget);

  return {
    sessionId: id,
    status: parseStatus(session.status),
    stage: parseStage(session.stage),
    isDevDemo: session.sourceType === "dev_seed",
    publicError: session.enginePublicError ?? session.errorPublic,
    draftCount: parseDraftCount(session.outputCountsJson),
    best25Targets,
    missingProof: mergeMissingPublicLinkProof({
      stored: [],
      intake: {
        filmLinkOptional: session.filmLinkOptional,
        profileLinkOptional: session.profileLinkOptional,
      },
      athleteId: best25Targets[0]?.athleteId ?? null,
    }),
    targetStatuses: mapTargetStatuses(rows),
    eligibilityNote: session.eligibilityNote,
    verifiedRecommendationCount: session.verifiedRecommendationCount,
    withheldCount: session.withheldCount,
    pathwayBest25Count: session.pathwayBest25Count,
    pathwayAdditionalCount: session.pathwayAdditionalCount,
  };
}

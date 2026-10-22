import "server-only";

import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import {
  getDb,
  getWorkerNeonSql,
  __shouldUseNeonServerlessForTests,
} from "@/db/client";
import {
  recruitingBoardDrafts,
  recruitingBoardProofGaps,
  recruitingBoardSessions,
  recruitingBoardTargets,
  recruitingBoardVerificationEvents,
  recruitingBoardWeeklyTasks,
} from "@/db/schema/recruiting-board";
import { gatePackageForClient } from "./safety-gates";
import {
  clientEligibilityPathway,
  parseStoredCount,
} from "./client-eligibility-pathway";
import { mergeMissingPublicLinkProof } from "./proof-readiness";
import { resolveOwnedBoardReadiness } from "./owned-board-readiness";
import {
  draftRowToOutreachDraft,
  parseOutputCountsJson,
  targetRowToRecruitingTarget,
  targetRowsToStatusMap,
  weeklyTasksToTracker,
} from "./session-db-mapper";
import { createDefaultWeeklyTracker } from "./weekly-tracker";
import type {
  AthleteFacingWeeklyPackage,
  ClientRecruitingPackage,
  MissingProofItem,
  OutreachDraft,
  RecruitingJobStage,
  RecruitingJobStatus,
  RecruitingTarget,
  TargetStatusMap,
  UrlVerification,
  WeeklyRecruitingTracker,
} from "./types";

/** Soft caps for owned-board first paint (Workers Neon HTTP budget). */
export const OWNED_BOARD_BEST25_LIMIT = 25;
export const OWNED_BOARD_PROOF_GAP_LIMIT = 50;
export const OWNED_BOARD_DRAFT_LIMIT = 25;
export const OWNED_BOARD_SUMMARY_MAX_BYTES = 96_768;

export type OwnedBoardSurface = "board" | "drafts" | "plan";

export type OwnedBoardSummary = {
  sessionId: string;
  status: RecruitingJobStatus;
  stage: RecruitingJobStage;
  isDevDemo: boolean;
  publicError: string | null;
  draftCount: number;
  best25Targets: RecruitingTarget[];
  missingProof: MissingProofItem[];
  verifications: UrlVerification[];
  targetStatuses: TargetStatusMap;
  /** Empty on board surface; populated for drafts surface. */
  outreachDrafts: OutreachDraft[];
  /** Default empty tracker on board; populated for plan surface. */
  weeklyTracker: WeeklyRecruitingTracker;
  optionalDegraded: boolean;
  sourceType: string | null;
  athleteId: string | null;
  eligibilityNote?: string | null;
  verifiedRecommendationCount?: number | null;
  withheldCount?: number | null;
  pathwayBest25Count?: number | null;
  pathwayAdditionalCount?: number | null;
};

type SlimSessionRow = {
  id: string;
  status: string;
  sourceType: string | null;
  enginePublicError: string | null;
  errorPublic: string | null;
  outputCountsJson: Record<string, unknown> | null;
  stage: string | null;
  filmLinkOptional: string | null;
  profileLinkOptional: string | null;
  eligibilityNote: string | null;
  verifiedRecommendationCount: number | null;
  withheldCount: number | null;
  pathwayBest25Count: number | null;
  pathwayAdditionalCount: number | null;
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

function mapProofGap(row: {
  title: string;
  howToFix: string;
  priority: string;
}): MissingProofItem {
  return {
    athleteId: "",
    proofItem: row.title,
    priority: row.priority,
    notes: row.howToFix,
  };
}

function mapVerification(row: {
  targetId: string;
  createdAt: Date | string;
  metadataJson: unknown;
}): UrlVerification {
  const meta = asRecord(row.metadataJson) ?? {};
  const createdAt =
    row.createdAt instanceof Date
      ? row.createdAt.toISOString()
      : new Date(row.createdAt).toISOString();
  return {
    targetId: row.targetId,
    sourceUrl: typeof meta.sourceUrl === "string" ? meta.sourceUrl : "",
    verifiedAt: createdAt,
    note: typeof meta.note === "string" ? meta.note : undefined,
  };
}

async function loadSlimSession(sessionId: string): Promise<SlimSessionRow | null> {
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
      outputCountsJson: asRecord(row.output_counts_json),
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
    outputCountsJson: asRecord(row.outputCountsJson),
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

async function loadBest25TargetRows(sessionId: string) {
  if (__shouldUseNeonServerlessForTests()) {
    const sql = getWorkerNeonSql();
    const rows = (await sql`
      select
        id,
        rank,
        board_type,
        organization_name,
        level,
        region,
        state,
        source_url,
        fit_reason,
        warning_flags_json,
        status,
        source_opened_at,
        source_confirmed_at,
        do_not_use_at,
        raw_safe_json
      from recruiting_board_targets
      where session_id = ${sessionId}
        and board_type = 'best_25'
      order by rank asc
      limit ${OWNED_BOARD_BEST25_LIMIT}
    `) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      id: String(row.id),
      sessionId,
      rank: Number(row.rank),
      boardType: String(row.board_type ?? "best_25"),
      organizationName: String(row.organization_name ?? ""),
      level: String(row.level ?? ""),
      region: String(row.region ?? ""),
      state: row.state == null ? null : String(row.state),
      sourceUrl: String(row.source_url ?? ""),
      fitReason: String(row.fit_reason ?? ""),
      warningFlagsJson: Array.isArray(row.warning_flags_json)
        ? (row.warning_flags_json as string[])
        : [],
      status: String(row.status ?? "new"),
      sourceOpenedAt: row.source_opened_at
        ? new Date(String(row.source_opened_at))
        : null,
      sourceConfirmedAt: row.source_confirmed_at
        ? new Date(String(row.source_confirmed_at))
        : null,
      doNotUseAt: row.do_not_use_at ? new Date(String(row.do_not_use_at)) : null,
      rawSafeJson: asRecord(row.raw_safe_json) ?? {},
    }));
  }

  return getDb()
    .select()
    .from(recruitingBoardTargets)
    .where(
      and(
        eq(recruitingBoardTargets.sessionId, sessionId),
        eq(recruitingBoardTargets.boardType, "best_25"),
      ),
    )
    .orderBy(asc(recruitingBoardTargets.rank))
    .limit(OWNED_BOARD_BEST25_LIMIT);
}

async function loadProofGaps(sessionId: string): Promise<MissingProofItem[]> {
  if (__shouldUseNeonServerlessForTests()) {
    const sql = getWorkerNeonSql();
    const rows = (await sql`
      select title, how_to_fix, priority
      from recruiting_board_proof_gaps
      where session_id = ${sessionId}
      order by id asc
      limit ${OWNED_BOARD_PROOF_GAP_LIMIT}
    `) as Array<Record<string, unknown>>;
    return rows.map((row) =>
      mapProofGap({
        title: String(row.title ?? ""),
        howToFix: String(row.how_to_fix ?? ""),
        priority: String(row.priority ?? "Medium"),
      }),
    );
  }

  const rows = await getDb()
    .select({
      title: recruitingBoardProofGaps.title,
      howToFix: recruitingBoardProofGaps.howToFix,
      priority: recruitingBoardProofGaps.priority,
    })
    .from(recruitingBoardProofGaps)
    .where(eq(recruitingBoardProofGaps.sessionId, sessionId))
    .limit(OWNED_BOARD_PROOF_GAP_LIMIT);
  return rows.map(mapProofGap);
}

async function loadLatestVerifications(
  sessionId: string,
  targetIds: string[],
): Promise<UrlVerification[]> {
  if (targetIds.length === 0) return [];

  if (__shouldUseNeonServerlessForTests()) {
    const sql = getWorkerNeonSql();
    const rows = (await sql`
      select distinct on (e.target_id)
        e.target_id,
        e.created_at,
        e.metadata_json
      from recruiting_board_verification_events e
      where e.session_id = ${sessionId}
        and e.event_type = 'source_confirmed'
        and e.target_id = any(${targetIds})
      order by e.target_id, e.created_at desc
      limit ${targetIds.length}
    `) as Array<Record<string, unknown>>;
    return rows.map((row) =>
      mapVerification({
        targetId: String(row.target_id),
        createdAt: (row.created_at as Date | string) ?? new Date().toISOString(),
        metadataJson: row.metadata_json,
      }),
    );
  }

  const rows = await getDb()
    .select()
    .from(recruitingBoardVerificationEvents)
    .where(
      and(
        eq(recruitingBoardVerificationEvents.sessionId, sessionId),
        eq(recruitingBoardVerificationEvents.eventType, "source_confirmed"),
        inArray(recruitingBoardVerificationEvents.targetId, targetIds),
      ),
    )
    .orderBy(desc(recruitingBoardVerificationEvents.createdAt));

  const latest = new Map<string, UrlVerification>();
  for (const row of rows) {
    if (latest.has(row.targetId)) continue;
    latest.set(row.targetId, mapVerification(row));
  }
  return [...latest.values()];
}

async function loadOutreachDrafts(sessionId: string): Promise<OutreachDraft[]> {
  if (__shouldUseNeonServerlessForTests()) {
    const sql = getWorkerNeonSql();
    const rows = (await sql`
      select
        id,
        target_id,
        draft_type,
        draft_text_safe,
        edited_text_safe,
        personalization_checklist_json,
        copy_unlocked,
        copied_at,
        warning_flags_json
      from recruiting_board_drafts
      where session_id = ${sessionId}
      order by id asc
      limit ${OWNED_BOARD_DRAFT_LIMIT}
    `) as Array<Record<string, unknown>>;
    return rows.map((row) =>
      draftRowToOutreachDraft({
        id: String(row.id),
        sessionId,
        targetId: row.target_id == null ? null : String(row.target_id),
        draftType: String(row.draft_type ?? "outreach"),
        draftTextSafe: String(row.draft_text_safe ?? ""),
        editedTextSafe:
          row.edited_text_safe == null ? null : String(row.edited_text_safe),
        personalizationChecklistJson: asRecord(row.personalization_checklist_json) ?? {},
        copyUnlocked: Boolean(row.copy_unlocked),
        copiedAt: row.copied_at ? new Date(String(row.copied_at)) : null,
        warningFlagsJson: Array.isArray(row.warning_flags_json)
          ? (row.warning_flags_json as string[])
          : [],
      }),
    );
  }

  const rows = await getDb()
    .select()
    .from(recruitingBoardDrafts)
    .where(eq(recruitingBoardDrafts.sessionId, sessionId))
    .limit(OWNED_BOARD_DRAFT_LIMIT);
  return rows.map(draftRowToOutreachDraft);
}

async function loadWeeklyTracker(sessionId: string): Promise<WeeklyRecruitingTracker> {
  if (__shouldUseNeonServerlessForTests()) {
    const sql = getWorkerNeonSql();
    const rows = (await sql`
      select step_key, title, status, notes, updated_at
      from recruiting_board_weekly_tasks
      where session_id = ${sessionId}
      order by step_key asc
      limit 5
    `) as Array<Record<string, unknown>>;
    return weeklyTasksToTracker(
      rows.map((row) => ({
        id: crypto.randomUUID(),
        sessionId,
        stepKey: String(row.step_key ?? ""),
        title: String(row.title ?? ""),
        status: String(row.status ?? "not_started"),
        notes: String(row.notes ?? ""),
        updatedAt: row.updated_at
          ? new Date(String(row.updated_at))
          : new Date(),
      })),
    );
  }

  const rows = await getDb()
    .select()
    .from(recruitingBoardWeeklyTasks)
    .where(eq(recruitingBoardWeeklyTasks.sessionId, sessionId))
    .limit(5);
  return weeklyTasksToTracker(rows);
}

/**
 * Lightweight owned Recruiting Board first-paint reader.
 * Avoids session SELECT *, package markdown, Additional 75, and draft bodies
 * unless explicitly requested via surface.
 */
export async function loadOwnedBoardSummary(
  sessionId: string,
  options: { surface?: OwnedBoardSurface } = {},
): Promise<OwnedBoardSummary | null> {
  const id = sessionId?.trim();
  if (!id) return null;

  const surface: OwnedBoardSurface = options.surface ?? "board";
  let optionalDegraded = false;

  const session = await loadSlimSession(id);
  if (!session) return null;

  const counts = parseOutputCountsJson(session.outputCountsJson);
  let best25Targets: RecruitingTarget[] = [];
  let missingProof: MissingProofItem[] = [];
  let verifications: UrlVerification[] = [];
  let targetStatuses: TargetStatusMap = {};
  let outreachDrafts: OutreachDraft[] = [];
  let weeklyTracker = createDefaultWeeklyTracker();

  // Bounded independent reads run concurrently to cut cold wall duration.
  const [targetsOutcome, proofOutcome] = await Promise.allSettled([
    loadBest25TargetRows(id),
    loadProofGaps(id),
  ]);

  if (targetsOutcome.status === "fulfilled") {
    best25Targets = [];
    for (const row of targetsOutcome.value) {
      try {
        best25Targets.push(targetRowToRecruitingTarget(row));
      } catch {
        optionalDegraded = true;
      }
    }
    try {
      targetStatuses = targetRowsToStatusMap(targetsOutcome.value);
    } catch {
      optionalDegraded = true;
      targetStatuses = {};
    }
  } else {
    optionalDegraded = true;
    best25Targets = [];
    targetStatuses = {};
  }

  if (proofOutcome.status === "fulfilled") {
    missingProof = proofOutcome.value;
  } else {
    optionalDegraded = true;
    missingProof = [];
  }
  missingProof = mergeMissingPublicLinkProof({
    stored: missingProof,
    intake: {
      filmLinkOptional: session.filmLinkOptional,
      profileLinkOptional: session.profileLinkOptional,
    },
    athleteId: best25Targets[0]?.athleteId ?? null,
  });

  try {
    verifications = await loadLatestVerifications(
      id,
      best25Targets.map((target) => target.id),
    );
  } catch {
    optionalDegraded = true;
    verifications = [];
  }

  if (surface === "drafts") {
    try {
      outreachDrafts = await loadOutreachDrafts(id);
    } catch {
      optionalDegraded = true;
      outreachDrafts = [];
    }
  }

  if (surface === "plan") {
    try {
      weeklyTracker = await loadWeeklyTracker(id);
    } catch {
      optionalDegraded = true;
      weeklyTracker = createDefaultWeeklyTracker();
    }
  }

  return {
    sessionId: id,
    status: parseStatus(session.status),
    stage: parseStage(session.stage),
    isDevDemo: session.sourceType === "dev_seed",
    publicError: session.enginePublicError ?? session.errorPublic,
    draftCount: counts.drafts,
    best25Targets,
    missingProof,
    verifications,
    targetStatuses,
    outreachDrafts,
    weeklyTracker,
    optionalDegraded,
    sourceType: session.sourceType,
    athleteId: best25Targets[0]?.athleteId ?? null,
    eligibilityNote: session.eligibilityNote,
    verifiedRecommendationCount: session.verifiedRecommendationCount,
    withheldCount: session.withheldCount,
    pathwayBest25Count: session.pathwayBest25Count,
    pathwayAdditionalCount: session.pathwayAdditionalCount,
  };
}

/**
 * Gate the lightweight owned-board summary for athlete clients.
 * Never includes Additional 75, intake, operator markdown, or coach notes.
 * Draft bodies are included only when the summary loader populated them.
 */
export function gateBoardSummaryForClient(
  summary: OwnedBoardSummary,
): ClientRecruitingPackage {
  const best25 = summary.best25Targets;
  const readiness = resolveOwnedBoardReadiness({
    status: summary.status,
    best25Count: best25.length,
    optionalDegraded: summary.optionalDegraded,
  });
  const pkg: AthleteFacingWeeklyPackage | null =
    readiness.hasDurableBoard ||
    best25.length > 0 ||
    summary.outreachDrafts.length > 0 ||
    summary.missingProof.length > 0 ||
    summary.status === "failed"
      ? {
          parsedAt: new Date().toISOString(),
          best25Targets: best25,
          additional75Targets: [],
          outreachDrafts: summary.outreachDrafts,
          missingProof: summary.missingProof,
          pathwaySummary: clientEligibilityPathway({
            eligibilityNote: summary.eligibilityNote,
            verifiedRecommendationCount: summary.verifiedRecommendationCount,
            withheldCount: summary.withheldCount,
            best25Count: summary.pathwayBest25Count ?? best25.length,
            additional75Count: summary.pathwayAdditionalCount,
          }),
        }
      : null;

  const gated = gatePackageForClient(
    summary.sessionId,
    readiness.clientStatus,
    readiness.hasDurableBoard ? "done" : summary.stage,
    pkg
      ? {
          ...pkg,
          targetExpansionReportMd: "",
          readmeWeeklyUseMd: "",
        }
      : null,
    summary.verifications,
    summary.publicError ?? undefined,
    summary.weeklyTracker,
    summary.targetStatuses,
    summary.isDevDemo,
    summary.draftCount,
    {
      athleteId: summary.athleteId,
      engineUsed: summary.sourceType === "external_engine",
    },
  );

  if (readiness.state) {
    gated.state = readiness.state;
  }

  if (summary.optionalDegraded) {
    gated.optionalDegraded = true;
  }
  return gated;
}

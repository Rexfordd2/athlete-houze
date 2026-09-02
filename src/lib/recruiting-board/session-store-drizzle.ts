import "server-only";

import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { getDb, getWorkerNeonSql, __shouldUseNeonServerlessForTests } from "@/db/client";
import { isOwnedAthleteUuid } from "@/lib/auth/owned-athlete-id";
import {
  recruitingBoardCoachNotes,
  recruitingBoardDrafts,
  recruitingBoardProofGaps,
  recruitingBoardSessions,
  recruitingBoardTargets,
  recruitingBoardVerificationEvents,
  recruitingBoardWeeklyTasks,
} from "@/db/schema/recruiting-board";
import { mapCoachTargetAction } from "./coach-review";
import {
  assembleSessionFromRows,
  buildPackageSummaryFromSession,
  buildOutputCountsFromPackage,
  outreachDraftToRow,
  proofGapsFromPackage,
  recruitingTargetToRow,
  sessionToSessionRow,
  trackerToWeeklyTaskRows,
  weeklyTasksToTracker,
} from "./session-db-mapper";
import {
  buildSessionResumeSummary,
  isSessionResumable,
  RECENT_SESSION_MAX_AGE_MS,
} from "./session-resume";
import type {
  ListRecentSessionsOptions,
  RecruitingBoardSourceType,
  RecruitingSessionStore,
  RecruitingSessionStoreCore,
} from "./session-store.types";
import {
  deriveRecruitingBoardSourceType,
  engineModeForSourceType,
  withSessionStoreAliases,
} from "./session-store.types";
import {
  autoAdvanceStatusAfterSourceVerification,
  buildInitialTargetStatuses,
  isTargetWorkflowStatus,
  normalizeTargetStatuses,
  patchTargetStatus,
  validateTargetStatusChange,
} from "./target-status";
import { createDefaultWeeklyTracker, patchWeeklyTracker } from "./weekly-tracker";
import type {
  CoachSessionNote,
  RecruitingBoardSession,
  RecruitingTarget,
} from "./types";

const sessionWriteChains = new Map<string, Promise<unknown>>();

async function withSessionWriteLock<T>(
  sessionId: string,
  operation: () => Promise<T>,
): Promise<T> {
  const previous = sessionWriteChains.get(sessionId) ?? Promise.resolve();
  const run = previous.then(operation, operation);
  sessionWriteChains.set(sessionId, run.then(
    () => undefined,
    () => undefined,
  ));
  return run;
}

function mapSessionRow(
  row: Record<string, unknown>,
): typeof recruitingBoardSessions.$inferSelect {
  return {
    id: String(row.id),
    athleteId: String(row.athlete_id),
    status: row.status as typeof recruitingBoardSessions.$inferSelect.status,
    createdAt: new Date(String(row.created_at)),
    updatedAt: new Date(String(row.updated_at)),
    completedAt: row.completed_at ? new Date(String(row.completed_at)) : null,
    failedAt: row.failed_at ? new Date(String(row.failed_at)) : null,
    errorPublic: (row.error_public as string | null) ?? null,
    errorInternal: (row.error_internal as string | null) ?? null,
    intakeSnapshotJson: (row.intake_snapshot_json as Record<string, unknown>) ?? {},
    packageSummaryJson: (row.package_summary_json as Record<string, unknown>) ?? {},
    outputCountsJson: (row.output_counts_json as Record<string, unknown>) ?? {},
    sourceType: row.source_type as typeof recruitingBoardSessions.$inferSelect.sourceType,
    externalJobId: (row.external_job_id as string | null) ?? null,
    engineMode: (row.engine_mode as typeof recruitingBoardSessions.$inferSelect.engineMode) ?? null,
    engineStatus:
      (row.engine_status as typeof recruitingBoardSessions.$inferSelect.engineStatus) ?? null,
    lastPolledAt: row.last_polled_at ? new Date(String(row.last_polled_at)) : null,
    nextPollAfter: row.next_poll_after ? new Date(String(row.next_poll_after)) : null,
    enginePublicError: (row.engine_public_error as string | null) ?? null,
    engineInternalErrorCode: (row.engine_internal_error_code as string | null) ?? null,
    authenticatedOwnerUserId: (row.authenticated_owner_user_id as string | null) ?? null,
  };
}

function asJsonRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}

function mapTargetRow(
  row: Record<string, unknown>,
  sessionId: string,
): typeof recruitingBoardTargets.$inferSelect {
  return {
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
    warningFlagsJson: asStringArray(row.warning_flags_json),
    status: String(row.status ?? "new"),
    sourceOpenedAt: row.source_opened_at
      ? new Date(String(row.source_opened_at))
      : null,
    sourceConfirmedAt: row.source_confirmed_at
      ? new Date(String(row.source_confirmed_at))
      : null,
    doNotUseAt: row.do_not_use_at ? new Date(String(row.do_not_use_at)) : null,
    rawSafeJson: asJsonRecord(row.raw_safe_json),
  };
}

function mapDraftRow(
  row: Record<string, unknown>,
  sessionId: string,
): typeof recruitingBoardDrafts.$inferSelect {
  return {
    id: String(row.id),
    sessionId,
    targetId: row.target_id == null ? null : String(row.target_id),
    draftType: String(row.draft_type ?? "outreach"),
    draftTextSafe: String(row.draft_text_safe ?? ""),
    editedTextSafe:
      row.edited_text_safe == null ? null : String(row.edited_text_safe),
    personalizationChecklistJson: asJsonRecord(row.personalization_checklist_json),
    copyUnlocked: Boolean(row.copy_unlocked),
    copiedAt: row.copied_at ? new Date(String(row.copied_at)) : null,
    warningFlagsJson: asStringArray(row.warning_flags_json),
  };
}

async function fetchSessionBundle(db: DbClient, sessionId: string) {
  // Drizzle query-builder SELECTs fail on Cloudflare Workers + Neon HTTP.
  // Reuse one neon client and load Message Studio–critical children
  // (targets + drafts) via tagged SQL. Heavier child tables stay deferred.
  const useNeon = __shouldUseNeonServerlessForTests();
  let session: typeof recruitingBoardSessions.$inferSelect | null = null;

  if (useNeon) {
    const sql = getWorkerNeonSql();
    const rows = (await sql`
      select *
      from recruiting_board_sessions
      where id = ${sessionId}
    `) as Array<Record<string, unknown>>;
    session = rows[0] ? mapSessionRow(rows[0]) : null;
  } else {
    const [row] = await db
      .select()
      .from(recruitingBoardSessions)
      .where(eq(recruitingBoardSessions.id, sessionId))
      .limit(1);
    session = row ?? null;
  }

  if (!session) return null;

  let targets: Array<typeof recruitingBoardTargets.$inferSelect> = [];
  let drafts: Array<typeof recruitingBoardDrafts.$inferSelect> = [];
  let proofGaps: Array<typeof recruitingBoardProofGaps.$inferSelect> = [];
  let weeklyTasks: Array<typeof recruitingBoardWeeklyTasks.$inferSelect> = [];
  let verificationEvents: Array<
    typeof recruitingBoardVerificationEvents.$inferSelect
  > = [];
  let coachNotes: Array<typeof recruitingBoardCoachNotes.$inferSelect> = [];

  if (useNeon) {
    const sql = getWorkerNeonSql();
    const [targetRowsRaw, draftRowsRaw] = await Promise.all([
      sql`
        select *
        from recruiting_board_targets
        where session_id = ${sessionId}
        order by board_type asc, rank asc
      `,
      sql`
        select *
        from recruiting_board_drafts
        where session_id = ${sessionId}
      `,
    ]);
    targets = (targetRowsRaw as Array<Record<string, unknown>>).map((row) =>
      mapTargetRow(row, sessionId),
    );
    drafts = (draftRowsRaw as Array<Record<string, unknown>>).map((row) =>
      mapDraftRow(row, sessionId),
    );
  } else {
    [targets, drafts, proofGaps, weeklyTasks, verificationEvents, coachNotes] =
      await Promise.all([
        db
          .select()
          .from(recruitingBoardTargets)
          .where(eq(recruitingBoardTargets.sessionId, sessionId)),
        db
          .select()
          .from(recruitingBoardDrafts)
          .where(eq(recruitingBoardDrafts.sessionId, sessionId)),
        db
          .select()
          .from(recruitingBoardProofGaps)
          .where(eq(recruitingBoardProofGaps.sessionId, sessionId)),
        db
          .select()
          .from(recruitingBoardWeeklyTasks)
          .where(eq(recruitingBoardWeeklyTasks.sessionId, sessionId)),
        db
          .select()
          .from(recruitingBoardVerificationEvents)
          .where(eq(recruitingBoardVerificationEvents.sessionId, sessionId)),
        db
          .select()
          .from(recruitingBoardCoachNotes)
          .where(eq(recruitingBoardCoachNotes.sessionId, sessionId)),
      ]);
  }

  return assembleSessionFromRows({
    session,
    targets,
    drafts,
    proofGaps,
    weeklyTasks,
    verificationEvents,
    coachNotes,
  });
}

function resolveSourceType(
  session: RecruitingBoardSession,
  explicit?: RecruitingBoardSourceType,
): RecruitingBoardSourceType {
  return deriveRecruitingBoardSourceType(session, explicit);
}

function findDraftTargetId(
  draftOrgName: string,
  targets: RecruitingTarget[],
): string | null {
  const match = targets.find(
    (target) => target.organizationName.toLowerCase() === draftOrgName.toLowerCase(),
  );
  return match?.id ?? null;
}

async function persistWeeklyTasks(
  db: DbClient,
  sessionId: string,
  session: RecruitingBoardSession,
): Promise<void> {
  await db
    .delete(recruitingBoardWeeklyTasks)
    .where(eq(recruitingBoardWeeklyTasks.sessionId, sessionId));
  const rows = trackerToWeeklyTaskRows(sessionId, session.weeklyTracker);
  if (rows.length > 0) {
    await db.insert(recruitingBoardWeeklyTasks).values(rows);
  }
}

async function persistPackageChildren(
  db: DbClient,
  sessionId: string,
  session: RecruitingBoardSession,
): Promise<void> {
  const pkg = session.package;
  if (!pkg) return;

  const statuses = normalizeTargetStatuses(
    pkg.best25Targets,
    session.targetStatuses,
    session.verifications,
  );

  await db.delete(recruitingBoardTargets).where(eq(recruitingBoardTargets.sessionId, sessionId));
  await db.delete(recruitingBoardDrafts).where(eq(recruitingBoardDrafts.sessionId, sessionId));
  await db
    .delete(recruitingBoardProofGaps)
    .where(eq(recruitingBoardProofGaps.sessionId, sessionId));

  const targetRows = [
    ...pkg.best25Targets.map((target) => {
      const workflowStatus = statuses[target.id]?.status ?? "new";
      const verified = session.verifications.some((v) => v.targetId === target.id);
      return recruitingTargetToRow(
        sessionId,
        target,
        "best_25",
        workflowStatus,
        verified ? new Date(session.verifications.find((v) => v.targetId === target.id)!.verifiedAt) : null,
        workflowStatus === "do_not_use" ? new Date() : null,
      );
    }),
    ...pkg.additional75Targets.map((target) =>
      recruitingTargetToRow(sessionId, target, "additional", "new", null, null),
    ),
  ];

  if (targetRows.length > 0) {
    // Neon HTTP / Workers can fail a single large insert after the delete.
    // Batch so a completed external package still lands durably.
    const BATCH = 20;
    for (let i = 0; i < targetRows.length; i += BATCH) {
      await db
        .insert(recruitingBoardTargets)
        .values(targetRows.slice(i, i + BATCH));
    }
  }

  const draftRows = pkg.outreachDrafts.map((draft) =>
    outreachDraftToRow(
      sessionId,
      draft,
      findDraftTargetId(draft.organizationName, pkg.best25Targets),
    ),
  );
  if (draftRows.length > 0) {
    const BATCH = 20;
    for (let i = 0; i < draftRows.length; i += BATCH) {
      await db
        .insert(recruitingBoardDrafts)
        .values(draftRows.slice(i, i + BATCH));
    }
  }

  const gapRows = proofGapsFromPackage(sessionId, pkg);
  if (gapRows.length > 0) {
    await db.insert(recruitingBoardProofGaps).values(gapRows);
  }
}

async function upsertSessionRow(
  db: DbClient,
  session: RecruitingBoardSession,
  sourceType: RecruitingBoardSourceType,
): Promise<void> {
  const now = new Date();
  const row = sessionToSessionRow(session, sourceType);
  let athleteId = row.athleteId;

  // Never let intake web-athlete-* keys overwrite an owned UUID set at claim.
  if (!isOwnedAthleteUuid(athleteId)) {
    if (__shouldUseNeonServerlessForTests()) {
      const sql = getWorkerNeonSql();
      const existing = (await sql`
        select athlete_id
        from recruiting_board_sessions
        where id = ${session.id}::uuid
        limit 1
      `) as Array<{ athlete_id: string | null }>;
      const current = existing[0]?.athlete_id;
      if (current && isOwnedAthleteUuid(String(current))) {
        athleteId = String(current);
      }
    } else {
      const [existing] = await db
        .select({ athleteId: recruitingBoardSessions.athleteId })
        .from(recruitingBoardSessions)
        .where(eq(recruitingBoardSessions.id, session.id))
        .limit(1);
      if (existing?.athleteId && isOwnedAthleteUuid(existing.athleteId)) {
        athleteId = existing.athleteId;
      }
    }
  }

  await db
    .insert(recruitingBoardSessions)
    .values({
      ...row,
      athleteId,
      createdAt: new Date(session.createdAt),
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: recruitingBoardSessions.id,
      set: {
        athleteId,
        status: row.status,
        updatedAt: now,
        completedAt: row.completedAt,
        failedAt: row.failedAt,
        errorPublic: row.errorPublic,
        errorInternal: row.errorInternal,
        intakeSnapshotJson: row.intakeSnapshotJson,
        packageSummaryJson: row.packageSummaryJson,
        outputCountsJson: row.outputCountsJson,
        sourceType: row.sourceType,
        externalJobId: row.externalJobId,
        engineMode: row.engineMode,
        engineStatus: row.engineStatus,
        lastPolledAt: row.lastPolledAt,
        nextPollAfter: row.nextPollAfter,
        enginePublicError: row.enginePublicError,
        engineInternalErrorCode: row.engineInternalErrorCode,
        authenticatedOwnerUserId:
          row.authenticatedOwnerUserId ??
          session.authenticatedOwnerUserId ??
          undefined,
      },
    });
}

async function saveSessionDb(
  db: DbClient,
  session: RecruitingBoardSession,
  sourceType?: RecruitingBoardSourceType,
): Promise<void> {
  const resolvedSource = resolveSourceType(session, sourceType);
  session.sourceType = resolvedSource;
  session.updatedAt = new Date().toISOString();
  await upsertSessionRow(db, session, resolvedSource);
  await persistWeeklyTasks(db, session.id, session);
  if (session.package) {
    await persistPackageChildren(db, session.id, session);
  }
}

function createDrizzleRecruitingSessionStore(db: DbClient): RecruitingSessionStore {
  const core: RecruitingSessionStoreCore = {
    async createSession(intake, options) {
      const now = new Date();
      const sourceType = options?.sourceType ?? "local_engine";
      const engineMode = engineModeForSourceType(sourceType);
      const session: RecruitingBoardSession = {
        id: randomUUID(),
        status: "pending",
        stage: "queued",
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        intake,
        jobLog: [],
        package: null,
        verifications: [],
        weeklyTracker: createDefaultWeeklyTracker(now),
        sourceType,
        isDevDemo: sourceType === "dev_seed" ? true : undefined,
        engineMode,
        externalJobId: null,
        engineStatus: null,
        authenticatedOwnerUserId: options?.authenticatedOwnerUserId ?? null,
      };
      await db.insert(recruitingBoardSessions).values({
        id: session.id,
        athleteId: intake.athleteId,
        status: session.status,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
        failedAt: null,
        errorPublic: null,
        errorInternal: null,
        intakeSnapshotJson: intake as unknown as Record<string, unknown>,
        packageSummaryJson: buildPackageSummaryFromSession(session) as unknown as Record<
          string,
          unknown
        >,
        outputCountsJson: buildOutputCountsFromPackage(null) as unknown as Record<string, unknown>,
        sourceType,
        externalJobId: null,
        engineMode,
        engineStatus: null,
        lastPolledAt: null,
        nextPollAfter: null,
        enginePublicError: null,
        engineInternalErrorCode: null,
        authenticatedOwnerUserId: options?.authenticatedOwnerUserId ?? null,
      });
      const weeklyRows = trackerToWeeklyTaskRows(session.id, session.weeklyTracker);
      if (weeklyRows.length > 0) {
        await db.insert(recruitingBoardWeeklyTasks).values(weeklyRows);
      }
      return session;
    },

    async loadSession(sessionId) {
      return fetchSessionBundle(db, sessionId);
    },

    async saveSession(session) {
      await saveSessionDb(db, session);
    },

    async appendJobLog(sessionId, line) {
      return withSessionWriteLock(sessionId, async () => {
        const entry = `[${new Date().toISOString()}] ${line}`;
        // Workers load a session shell without package children. A full
        // saveSessionDb from that shell would rewrite output_counts to 0 and
        // can wipe targets if an empty package object is present. Patch only.
        if (__shouldUseNeonServerlessForTests()) {
          const sql = getWorkerNeonSql();
          await sql`
            update recruiting_board_sessions
            set
              package_summary_json = jsonb_set(
                coalesce(package_summary_json, '{}'::jsonb),
                '{jobLog}',
                coalesce(package_summary_json->'jobLog', '[]'::jsonb)
                  || ${JSON.stringify([entry])}::jsonb
              ),
              updated_at = now()
            where id = ${sessionId}::uuid
          `;
          return fetchSessionBundle(db, sessionId);
        }

        const session = await fetchSessionBundle(db, sessionId);
        if (!session) return null;
        session.jobLog.push(entry);
        await saveSessionDb(db, session);
        return session;
      });
    },

    async updateSessionStage(sessionId, stage, status = "running") {
      return withSessionWriteLock(sessionId, async () => {
        if (__shouldUseNeonServerlessForTests()) {
          const sql = getWorkerNeonSql();
          await sql`
            update recruiting_board_sessions
            set
              status = ${status},
              package_summary_json = jsonb_set(
                coalesce(package_summary_json, '{}'::jsonb),
                '{stage}',
                ${JSON.stringify(stage)}::jsonb
              ),
              updated_at = now()
            where id = ${sessionId}::uuid
          `;
          return fetchSessionBundle(db, sessionId);
        }

        const session = await fetchSessionBundle(db, sessionId);
        if (!session) return null;
        session.stage = stage;
        session.status = status;
        await saveSessionDb(db, session);
        return session;
      });
    },

    async markSessionFailed(sessionId, error) {
      return withSessionWriteLock(sessionId, async () => {
        const session = await fetchSessionBundle(db, sessionId);
        if (!session) return null;
        session.status = "failed";
        session.error = error;
        session.enginePublicError = error;
        session.engineStatus = "failed";
        await saveSessionDb(db, session);
        return session;
      });
    },

    async markSessionCompleted(sessionId, pkg) {
      return withSessionWriteLock(sessionId, async () => {
        const session = await fetchSessionBundle(db, sessionId);
        if (!session) return null;
        const hasTargets = pkg.best25Targets.length > 0;
        session.status = hasTargets ? "completed" : "completed_empty";
        session.stage = "done";
        session.package = pkg;
        session.error = undefined;
        session.enginePublicError = null;
        session.engineInternalErrorCode = null;
        session.engineStatus = "completed";
        session.nextPollAfter = null;
        session.targetStatuses = buildInitialTargetStatuses(pkg.best25Targets);
        await saveSessionDb(db, session);
        return session;
      });
    },

    async addUrlVerification(sessionId, verification) {
      // Targeted writes only — never rewrite package children from a partial
      // Worker session shell (would wipe Additional 75 / drafts).
      const [target] = await db
        .select({
          id: recruitingBoardTargets.id,
          status: recruitingBoardTargets.status,
        })
        .from(recruitingBoardTargets)
        .where(
          and(
            eq(recruitingBoardTargets.sessionId, sessionId),
            eq(recruitingBoardTargets.id, verification.targetId),
          ),
        )
        .limit(1);
      if (!target) return null;

      const nextStatus = autoAdvanceStatusAfterSourceVerification(
        isTargetWorkflowStatus(target.status) ? target.status : "new",
      );

      await db.insert(recruitingBoardVerificationEvents).values({
        sessionId,
        targetId: verification.targetId,
        eventType: "source_confirmed",
        createdAt: new Date(verification.verifiedAt),
        metadataJson: {
          sourceUrl: verification.sourceUrl,
          note: verification.note,
        },
      });

      await db
        .update(recruitingBoardTargets)
        .set({
          sourceConfirmedAt: new Date(verification.verifiedAt),
          status: nextStatus,
        })
        .where(eq(recruitingBoardTargets.id, verification.targetId));

      await db
        .update(recruitingBoardSessions)
        .set({ updatedAt: new Date() })
        .where(eq(recruitingBoardSessions.id, sessionId));

      return fetchSessionBundle(db, sessionId);
    },

    async updateTargetWorkflowStatus(sessionId, targetId, status) {
      const [target] = await db
        .select({ id: recruitingBoardTargets.id })
        .from(recruitingBoardTargets)
        .where(
          and(
            eq(recruitingBoardTargets.sessionId, sessionId),
            eq(recruitingBoardTargets.id, targetId),
          ),
        )
        .limit(1);
      if (!target) return null;

      const [verified] = await db
        .select({ id: recruitingBoardVerificationEvents.id })
        .from(recruitingBoardVerificationEvents)
        .where(
          and(
            eq(recruitingBoardVerificationEvents.sessionId, sessionId),
            eq(recruitingBoardVerificationEvents.targetId, targetId),
            eq(recruitingBoardVerificationEvents.eventType, "source_confirmed"),
          ),
        )
        .limit(1);

      const validation = validateTargetStatusChange(status, Boolean(verified));
      if (!validation.ok) {
        throw new Error(validation.reason ?? "Invalid target status.");
      }

      await db
        .update(recruitingBoardTargets)
        .set({
          status,
          doNotUseAt: status === "do_not_use" ? new Date() : null,
        })
        .where(eq(recruitingBoardTargets.id, targetId));

      await db
        .update(recruitingBoardSessions)
        .set({ updatedAt: new Date() })
        .where(eq(recruitingBoardSessions.id, sessionId));

      return fetchSessionBundle(db, sessionId);
    },

    async updateWeeklyTrackerDay(sessionId, dayId, patch) {
      const [sessionRow] = await db
        .select({ id: recruitingBoardSessions.id })
        .from(recruitingBoardSessions)
        .where(eq(recruitingBoardSessions.id, sessionId))
        .limit(1);
      if (!sessionRow) return null;

      const existingTasks = await db
        .select()
        .from(recruitingBoardWeeklyTasks)
        .where(eq(recruitingBoardWeeklyTasks.sessionId, sessionId));
      const tracker = patchWeeklyTracker(
        weeklyTasksToTracker(existingTasks),
        dayId,
        patch,
      );

      await db
        .delete(recruitingBoardWeeklyTasks)
        .where(eq(recruitingBoardWeeklyTasks.sessionId, sessionId));
      const rows = trackerToWeeklyTaskRows(sessionId, tracker);
      if (rows.length > 0) {
        await db.insert(recruitingBoardWeeklyTasks).values(rows);
      }

      await db
        .update(recruitingBoardSessions)
        .set({ updatedAt: new Date() })
        .where(eq(recruitingBoardSessions.id, sessionId));

      return fetchSessionBundle(db, sessionId);
    },

    async addCoachSessionNote(sessionId, note: CoachSessionNote) {
      const session = await fetchSessionBundle(db, sessionId);
      if (!session) return null;

      await db.insert(recruitingBoardCoachNotes).values({
        id: note.id,
        sessionId,
        targetId: null,
        note: note.text,
        createdAt: new Date(note.createdAt),
        createdBy: null,
      });

      session.coachNotes = [...(session.coachNotes ?? []), note];
      return session;
    },

    async applyCoachTargetAction(sessionId, targetId, action) {
      const session = await fetchSessionBundle(db, sessionId);
      if (!session) return null;

      const target = session.package?.best25Targets.find((item) => item.id === targetId);
      if (!target) return null;

      const statuses = normalizeTargetStatuses(
        session.package?.best25Targets ?? [],
        session.targetStatuses,
        session.verifications,
      );
      const nextStatus = mapCoachTargetAction(action);
      session.targetStatuses = patchTargetStatus(statuses, targetId, nextStatus);

      await db
        .update(recruitingBoardTargets)
        .set({
          status: nextStatus,
          doNotUseAt: nextStatus === "do_not_use" ? new Date() : null,
        })
        .where(eq(recruitingBoardTargets.id, targetId));

      await saveSessionDb(db, session);
      return session;
    },

    async listRecentSessions(options: ListRecentSessionsOptions = {}) {
      const limit = Math.max(1, Math.min(options.limit ?? 20, 100));
      const cutoff = new Date(Date.now() - RECENT_SESSION_MAX_AGE_MS);
      const rows = options.authenticatedOwnerUserId
        ? await db
            .select()
            .from(recruitingBoardSessions)
            .where(
              eq(
                recruitingBoardSessions.authenticatedOwnerUserId,
                options.authenticatedOwnerUserId,
              ),
            )
            .orderBy(desc(recruitingBoardSessions.updatedAt))
            .limit(limit * 3)
        : options.athleteId
        ? await db
            .select()
            .from(recruitingBoardSessions)
            .where(eq(recruitingBoardSessions.athleteId, options.athleteId))
            .orderBy(desc(recruitingBoardSessions.updatedAt))
            .limit(limit * 3)
        : await db
            .select()
            .from(recruitingBoardSessions)
            .orderBy(desc(recruitingBoardSessions.updatedAt))
            .limit(limit * 3);

      const sessions: RecruitingBoardSession[] = [];
      for (const row of rows) {
        if (row.updatedAt < cutoff) continue;
        const session = await fetchSessionBundle(db, row.id);
        if (!session || !isSessionResumable(session)) continue;
        sessions.push(session);
        if (sessions.length >= limit) break;
      }
      return sessions;
    },

    async getResumeSummary(sessionId) {
      const session = await fetchSessionBundle(db, sessionId);
      if (!session || !isSessionResumable(session)) return null;
      return buildSessionResumeSummary(session);
    },
  };

  return withSessionStoreAliases(core);
}

let cachedStore: RecruitingSessionStore | null = null;

export function getDrizzleRecruitingSessionStore(db: DbClient = getDb()): RecruitingSessionStore {
  if (!cachedStore) {
    cachedStore = createDrizzleRecruitingSessionStore(db);
  }
  return cachedStore;
}

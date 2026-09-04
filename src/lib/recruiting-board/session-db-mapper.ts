import type {
  RecruitingBoardCoachNoteRow,
  RecruitingBoardDraftRow,
  RecruitingBoardProofGapRow,
  RecruitingBoardSessionRow,
  RecruitingBoardTargetRow,
  RecruitingBoardVerificationEventRow,
  RecruitingBoardWeeklyTaskRow,
} from "@/db/schema/recruiting-board";
import { formatTargetRegion } from "./target-board";
import { buildProofChecklist } from "./proof-checklist";
import { createDefaultWeeklyTracker, WEEKLY_TRACKER_PLAN } from "./weekly-tracker";
import type {
  CoachSessionNote,
  OutreachDraft,
  ParsedWeeklyPackage,
  RecruitingBoardSession,
  RecruitingIntakeInput,
  RecruitingJobStage,
  RecruitingTarget,
  TargetStatusMap,
  TargetWorkflowStatus,
  UrlVerification,
  WeeklyRecruitingTracker,
  WeeklyTrackerDayId,
} from "./types";
import type {
  OutputCountsJson,
  PackageSummaryJson,
  RecruitingBoardSourceType,
} from "./session-store.types";
import { isTargetWorkflowStatus } from "./target-status";

export function extractTargetState(target: RecruitingTarget): string | null {
  const stateMatch = target.fitReason.match(/\b([A-Z]{2})\b/);
  return stateMatch?.[1] ?? null;
}

export function parsePackageSummaryJson(
  value: Record<string, unknown> | null | undefined,
): PackageSummaryJson {
  const stage = value?.stage;
  return {
    stage: typeof stage === "string" ? (stage as RecruitingJobStage) : "queued",
    jobLog: Array.isArray(value?.jobLog)
      ? value.jobLog.filter((line): line is string => typeof line === "string")
      : [],
    parsedAt: typeof value?.parsedAt === "string" ? value.parsedAt : undefined,
    pathwaySummary:
      value?.pathwaySummary && typeof value.pathwaySummary === "object"
        ? (value.pathwaySummary as ParsedWeeklyPackage["pathwaySummary"])
        : null,
    targetExpansionReportMd:
      typeof value?.targetExpansionReportMd === "string"
        ? value.targetExpansionReportMd
        : "",
    readmeWeeklyUseMd:
      typeof value?.readmeWeeklyUseMd === "string" ? value.readmeWeeklyUseMd : "",
    authenticatedOwnerUserId:
      typeof value?.authenticatedOwnerUserId === "string"
        ? value.authenticatedOwnerUserId
        : null,
  };
}

export function parseOutputCountsJson(
  value: Record<string, unknown> | null | undefined,
): OutputCountsJson {
  return {
    best25: typeof value?.best25 === "number" ? value.best25 : 0,
    additional75: typeof value?.additional75 === "number" ? value.additional75 : 0,
    drafts: typeof value?.drafts === "number" ? value.drafts : 0,
    missingProof: typeof value?.missingProof === "number" ? value.missingProof : 0,
  };
}

export function buildPackageSummaryFromSession(
  session: RecruitingBoardSession,
): PackageSummaryJson {
  return {
    stage: session.stage,
    jobLog: session.jobLog,
    parsedAt: session.package?.parsedAt,
    pathwaySummary: session.package?.pathwaySummary ?? null,
    targetExpansionReportMd: session.package?.targetExpansionReportMd ?? "",
    readmeWeeklyUseMd: session.package?.readmeWeeklyUseMd ?? "",
    authenticatedOwnerUserId: session.authenticatedOwnerUserId ?? null,
  };
}

export function buildOutputCountsFromPackage(
  pkg: ParsedWeeklyPackage | null,
): OutputCountsJson {
  return {
    best25: pkg?.best25Targets.length ?? 0,
    additional75: pkg?.additional75Targets.length ?? 0,
    drafts: pkg?.outreachDrafts.length ?? 0,
    missingProof: pkg?.missingProof.length ?? 0,
  };
}

export function targetRowToRecruitingTarget(row: RecruitingBoardTargetRow): RecruitingTarget {
  const raw = row.rawSafeJson as unknown as RecruitingTarget;
  return {
    ...raw,
    id: row.id,
    organizationName: row.organizationName,
    opportunityLevel: row.level,
    bestContactUrl: row.sourceUrl,
    fitReason: row.fitReason,
    targetRank: row.rank,
    reviewFlags: Array.isArray(row.warningFlagsJson)
      ? (row.warningFlagsJson as RecruitingTarget["reviewFlags"])
      : raw.reviewFlags,
  };
}

/** Scope row PKs by session so concurrent boards do not collide on shared org ranks. */
export function scopeRecruitingBoardRowId(sessionId: string, localId: string): string {
  const prefix = `${sessionId}:`;
  if (localId.startsWith(prefix)) return localId;
  return `${prefix}${localId}`;
}

/** Strip a same-session `${sessionId}:` prefix. Leave other-session ids intact. */
export function unscopeRecruitingBoardRowId(
  sessionId: string | null | undefined,
  id: string,
): string {
  const trimmed = id.trim();
  const session = sessionId?.trim() ?? "";
  if (!session) return trimmed;
  const prefix = `${session}:`;
  if (trimmed.startsWith(prefix)) return trimmed.slice(prefix.length);
  const lowerPrefix = `${session.toLowerCase()}:`;
  if (trimmed.toLowerCase().startsWith(lowerPrefix)) {
    return trimmed.slice(session.length + 1);
  }
  return trimmed;
}

export function recruitingTargetToRow(
  sessionId: string,
  target: RecruitingTarget,
  boardType: "best_25" | "additional",
  workflowStatus: TargetWorkflowStatus,
  sourceConfirmedAt: Date | null,
  doNotUseAt: Date | null,
) {
  const scopedId = scopeRecruitingBoardRowId(sessionId, target.id);
  return {
    id: scopedId,
    sessionId,
    rank: target.targetRank,
    boardType,
    organizationName: target.organizationName,
    level: target.opportunityLevel,
    region: formatTargetRegion(target),
    state: extractTargetState(target),
    sourceUrl: target.bestContactUrl,
    fitReason: target.fitReason,
    warningFlagsJson: target.reviewFlags,
    status: workflowStatus,
    sourceOpenedAt: null as Date | null,
    sourceConfirmedAt,
    doNotUseAt,
    rawSafeJson: { ...target, id: scopedId } as unknown as Record<string, unknown>,
  };
}

export function draftRowToOutreachDraft(row: RecruitingBoardDraftRow): OutreachDraft {
  const meta = row.personalizationChecklistJson ?? {};
  const organizationName =
    typeof meta.organizationName === "string" ? meta.organizationName : "";
  const athleteId = typeof meta.athleteId === "string" ? meta.athleteId : "";
  const followUpDays =
    typeof meta.followUpDays === "number" ? meta.followUpDays : 7;

  const lines = row.draftTextSafe.split("\n\n");
  const subjectLine = lines[0] ?? "";
  const subject = subjectLine.startsWith("Subject: ")
    ? subjectLine.slice("Subject: ".length)
    : subjectLine;
  const body = lines.slice(1).join("\n\n");

  return {
    id: row.id,
    athleteId,
    organizationName,
    draftSubject: subject,
    draftBody: body,
    followUpDays,
    warnings: Array.isArray(row.warningFlagsJson) ? row.warningFlagsJson.join("; ") : "",
    draftOnly: true,
  };
}

export function outreachDraftToRow(
  sessionId: string,
  draft: OutreachDraft,
  targetId: string | null,
) {
  return {
    id: scopeRecruitingBoardRowId(sessionId, draft.id),
    sessionId,
    targetId: targetId ? scopeRecruitingBoardRowId(sessionId, targetId) : null,
    draftType: "outreach",
    draftTextSafe: `Subject: ${draft.draftSubject}\n\n${draft.draftBody}`,
    editedTextSafe: null as string | null,
    personalizationChecklistJson: {
      organizationName: draft.organizationName,
      athleteId: draft.athleteId,
      followUpDays: draft.followUpDays,
    },
    copyUnlocked: false,
    copiedAt: null as Date | null,
    warningFlagsJson: draft.warnings ? [draft.warnings] : [],
  };
}

export function weeklyTasksToTracker(
  tasks: RecruitingBoardWeeklyTaskRow[],
): WeeklyRecruitingTracker {
  const tracker = createDefaultWeeklyTracker();
  for (const task of tasks) {
    const dayId = task.stepKey as WeeklyTrackerDayId;
    if (!(dayId in tracker.days)) continue;
    tracker.days[dayId] = {
      status:
        task.status === "in_progress" || task.status === "done"
          ? task.status
          : "not_started",
      notes: task.notes,
    };
  }
  const latest = tasks.reduce<Date | null>((max, task) => {
    const updated = task.updatedAt;
    if (!max || updated > max) return updated;
    return max;
  }, null);
  if (latest) {
    tracker.updatedAt = latest.toISOString();
  }
  return tracker;
}

export function trackerToWeeklyTaskRows(
  sessionId: string,
  tracker: WeeklyRecruitingTracker | null | undefined,
): Array<{
  sessionId: string;
  stepKey: string;
  title: string;
  status: string;
  notes: string;
  updatedAt: Date;
}> {
  const normalized = tracker ?? createDefaultWeeklyTracker();
  const updatedAt = new Date(normalized.updatedAt);
  return WEEKLY_TRACKER_PLAN.map((day) => ({
    sessionId,
    stepKey: day.id,
    title: day.label,
    status: normalized.days[day.id].status,
    notes: normalized.days[day.id].notes,
    updatedAt,
  }));
}

export function verificationEventsToVerifications(
  events: RecruitingBoardVerificationEventRow[],
): UrlVerification[] {
  const latestByTarget = new Map<string, UrlVerification>();
  for (const event of events) {
    if (event.eventType !== "source_confirmed") continue;
    const metadata = event.metadataJson ?? {};
    const sourceUrl = typeof metadata.sourceUrl === "string" ? metadata.sourceUrl : "";
    const note = typeof metadata.note === "string" ? metadata.note : undefined;
    latestByTarget.set(event.targetId, {
      targetId: event.targetId,
      sourceUrl,
      verifiedAt: event.createdAt.toISOString(),
      note,
    });
  }
  return [...latestByTarget.values()];
}

export function coachNoteRowsToSessionNotes(
  rows: RecruitingBoardCoachNoteRow[],
): CoachSessionNote[] {
  return rows.map((row) => ({
    id: row.id,
    text: row.note,
    createdAt: row.createdAt.toISOString(),
  }));
}

export function targetRowsToStatusMap(
  rows: RecruitingBoardTargetRow[],
): TargetStatusMap {
  const map: TargetStatusMap = {};
  for (const row of rows) {
    if (!isTargetWorkflowStatus(row.status)) continue;
    map[row.id] = {
      targetId: row.id,
      status: row.status,
      updatedAt: row.sourceConfirmedAt?.toISOString()
        ?? row.doNotUseAt?.toISOString()
        ?? new Date().toISOString(),
    };
  }
  return map;
}

export function assembleSessionFromRows(input: {
  session: RecruitingBoardSessionRow;
  targets: RecruitingBoardTargetRow[];
  drafts: RecruitingBoardDraftRow[];
  proofGaps: RecruitingBoardProofGapRow[];
  weeklyTasks: RecruitingBoardWeeklyTaskRow[];
  verificationEvents: RecruitingBoardVerificationEventRow[];
  coachNotes: RecruitingBoardCoachNoteRow[];
}): RecruitingBoardSession {
  const summary = parsePackageSummaryJson(input.session.packageSummaryJson);
  const intake = input.session.intakeSnapshotJson as unknown as RecruitingIntakeInput;
  const best25Rows = input.targets
    .filter((row) => row.boardType === "best_25")
    .sort((a, b) => a.rank - b.rank);
  const additionalRows = input.targets
    .filter((row) => row.boardType === "additional")
    .sort((a, b) => a.rank - b.rank);

  const best25Targets = best25Rows.map(targetRowToRecruitingTarget);
  const additional75Targets = additionalRows.map(targetRowToRecruitingTarget);

  const outreachDrafts = input.drafts.map((row) => {
    const draft = draftRowToOutreachDraft(row);
    const matchingTarget = input.targets.find(
      (target) =>
        target.id === row.targetId ||
        best25Targets.some(
          (item) =>
            item.organizationName === draft.organizationName ||
            item.id === row.targetId,
        ),
    );
    return {
      ...draft,
      athleteId: intake.athleteId,
      organizationName:
        matchingTarget?.organizationName ??
        best25Targets.find((item) => item.id === row.targetId)?.organizationName ??
        draft.organizationName,
    };
  });

  const missingProof = input.proofGaps.map((gap) => ({
    athleteId: intake.athleteId,
    proofItem: gap.title,
    priority: gap.priority,
    notes: gap.howToFix,
  }));

  const pkg: ParsedWeeklyPackage | null =
    best25Targets.length > 0 || additional75Targets.length > 0 || outreachDrafts.length > 0
      ? {
          parsedAt: summary.parsedAt ?? input.session.updatedAt.toISOString(),
          best25Targets,
          additional75Targets,
          outreachDrafts,
          missingProof,
          pathwaySummary: summary.pathwaySummary ?? null,
          targetExpansionReportMd: summary.targetExpansionReportMd ?? "",
          readmeWeeklyUseMd: summary.readmeWeeklyUseMd ?? "",
        }
      : input.session.status === "completed" ||
          input.session.status === "completed_empty"
        ? {
            parsedAt: summary.parsedAt ?? input.session.updatedAt.toISOString(),
            best25Targets,
            additional75Targets,
            outreachDrafts,
            missingProof,
            pathwaySummary: summary.pathwaySummary ?? null,
            targetExpansionReportMd: summary.targetExpansionReportMd ?? "",
            readmeWeeklyUseMd: summary.readmeWeeklyUseMd ?? "",
          }
        : null;

  const sourceType = input.session.sourceType as RecruitingBoardSourceType;

  return {
    id: input.session.id,
    status: input.session.status as RecruitingBoardSession["status"],
    stage: summary.stage,
    createdAt: input.session.createdAt.toISOString(),
    updatedAt: input.session.updatedAt.toISOString(),
    intake,
    jobLog: summary.jobLog,
    package: pkg,
    verifications: verificationEventsToVerifications(input.verificationEvents),
    weeklyTracker: weeklyTasksToTracker(input.weeklyTasks),
    targetStatuses: targetRowsToStatusMap(input.targets),
    coachNotes: coachNoteRowsToSessionNotes(input.coachNotes),
    sourceType,
    isDevDemo: sourceType === "dev_seed",
    error: input.session.enginePublicError ?? input.session.errorPublic ?? undefined,
    externalJobId: input.session.externalJobId ?? null,
    engineMode: (input.session.engineMode as RecruitingBoardSession["engineMode"]) ?? null,
    engineStatus:
      (input.session.engineStatus as RecruitingBoardSession["engineStatus"]) ?? null,
    lastPolledAt: input.session.lastPolledAt?.toISOString() ?? null,
    nextPollAfter: input.session.nextPollAfter?.toISOString() ?? null,
    enginePublicError: input.session.enginePublicError ?? null,
    engineInternalErrorCode: input.session.engineInternalErrorCode ?? null,
    authenticatedOwnerUserId:
      input.session.authenticatedOwnerUserId ?? summary.authenticatedOwnerUserId ?? null,
  };
}

export function proofGapsFromPackage(
  sessionId: string,
  pkg: ParsedWeeklyPackage,
): Array<{
  id: string;
  sessionId: string;
  gapType: string;
  title: string;
  whyItMatters: string;
  howToFix: string;
  priority: string;
  resolvedAt: Date | null;
}> {
  const checklist = buildProofChecklist(pkg.missingProof);
  return checklist.map((item) => ({
    id: `${sessionId}-${item.id}`,
    sessionId,
    gapType: "missing_proof",
    title: item.whatIsMissing,
    whyItMatters: item.whyItMatters,
    howToFix: item.howToFix,
    priority: item.priority,
    resolvedAt: null,
  }));
}

export function sessionToSessionRow(
  session: RecruitingBoardSession,
  sourceType: RecruitingBoardSourceType,
): Omit<RecruitingBoardSessionRow, "createdAt" | "updatedAt"> & {
  createdAt?: Date;
  updatedAt?: Date;
} {
  const publicError =
    session.enginePublicError ?? session.error ?? null;
  return {
    id: session.id,
    athleteId: session.intake.athleteId,
    status: session.status,
    completedAt:
      session.status === "completed" || session.status === "completed_empty"
        ? new Date(session.updatedAt)
        : null,
    failedAt: session.status === "failed" ? new Date(session.updatedAt) : null,
    errorPublic: publicError,
    errorInternal: session.engineInternalErrorCode ?? null,
    intakeSnapshotJson: session.intake as unknown as Record<string, unknown>,
    packageSummaryJson: buildPackageSummaryFromSession(session) as unknown as Record<
      string,
      unknown
    >,
    outputCountsJson: buildOutputCountsFromPackage(session.package) as unknown as Record<
      string,
      unknown
    >,
    sourceType,
    externalJobId: session.externalJobId ?? null,
    engineMode: session.engineMode ?? null,
    engineStatus: session.engineStatus ?? null,
    lastPolledAt: session.lastPolledAt ? new Date(session.lastPolledAt) : null,
    nextPollAfter: session.nextPollAfter ? new Date(session.nextPollAfter) : null,
    enginePublicError: session.enginePublicError ?? null,
    engineInternalErrorCode: session.engineInternalErrorCode ?? null,
    authenticatedOwnerUserId: session.authenticatedOwnerUserId ?? null,
  };
}

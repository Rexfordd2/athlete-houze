/**
 * The one development task for an athlete.
 *
 * This is not a second recommender. `decideNextStep` still chooses what is
 * emphasized. This module only decides which single GameSpeed or Vanta task
 * the existing handoff may offer, from linked reports and the spine's
 * connectivity. Cross-source synthesis stays in its own module; a GameSpeed
 * trend is never read here as a cause of game performance.
 *
 * Precedence, in order:
 * 1. No usable GameSpeed baseline → run the baseline.
 * 2. Baseline present but stale or conflicting → recapture or review it.
 *    Do not advance to Vanta on that evidence.
 * 3. Fresh baseline and no valid Vanta proof → one first-step assessment.
 * 4. Vanta evidence stale, conflicting, or unusable → recapture that movement.
 * 5. A reviewed finding that needs a correction → one retry.
 * 6. A fresh published proof → no development task.
 *
 * Academic or schedule constraints may change the timing note only.
 */

import { FRESHNESS_WINDOW_MS, freshnessFromTimestamp } from "@/lib/integrations/freshness";
import type { StakeholderRole } from "@/lib/intelligence-spine/contract";
import type { ConcreteActivity } from "./build-handoffs";
import type {
  DevelopmentHistoryEntry,
  HandoffActor,
  HandoffConnectionStatus,
  HandoffEvidence,
  HandoffEvidenceFreshness,
  HandoffTaskType,
} from "./types";

export const FIRST_STEP_MOVEMENT_ID = "first-step-acceleration";

export const GAMESPEED_NOT_GAME_PERFORMANCE =
  "This is app-recorded practice evidence, not independently verified game performance, and it is not a claim that practice scores caused a game result.";

const SCHEDULE_TIMING_NOTE =
  "Do this when your schedule allows. A saved schedule or academic constraint changes only when you do it.";

const PRIVATE_GOAL =
  /gpa|diagnos|injur|medical|concussion|rank|scholarship|nil deal|health/i;

export interface DevelopmentReportFact {
  sourceApp: "gamespeed" | "vanta";
  occurredAt: string;
  linked: boolean;
  conflicting: boolean;
  consentRevoked: boolean;
  eventType: string;
  movementId: string | null;
  nextAction: "retry" | "review" | "advance" | "override" | null;
  requiresReview: boolean;
  publishedToAthlete: boolean | null;
  confidenceBand: "high" | "medium" | "low" | "unknown" | null;
}

export interface DevelopmentConstraints {
  actor: HandoffActor;
  /** Timing only. Never a barrier title, a rank, or a health note. */
  timingNote: string | null;
  /** A saved goal that is safe to repeat. Null when it would disclose health or rank. */
  goalLabel: string | null;
}

export interface ProjectedDevelopmentSource {
  status: HandoffConnectionStatus;
  detail: string;
  reportCount: number;
  stale: boolean;
  lastSuccessAt: string | null;
}

export interface DevelopmentTaskDraft {
  provider: "gamespeed" | "vanta";
  taskType: HandoffTaskType;
  activity: ConcreteActivity;
  evidence: HandoffEvidence;
  timingNote: string | null;
  verifiedHistory: DevelopmentHistoryEntry[];
  manualFallback: string;
}

export interface DevelopmentTaskDecision {
  draft: DevelopmentTaskDraft | null;
  suppressed: Array<{
    provider: "gamespeed" | "vanta";
    reason: "already_done" | "not_the_development_task" | "no_concrete_activity";
    detail: string;
  }>;
  history: DevelopmentHistoryEntry[];
}

type ReportLike = {
  sourceApp: string;
  occurredAt: Date | string;
  identityStatus?: string | null;
  eventType: string;
  processingStatus?: string | null;
  payload?: unknown;
  confidence?: unknown;
  consent?: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function nextActionOf(value: unknown): DevelopmentReportFact["nextAction"] {
  if (value === "retry" || value === "review" || value === "advance" || value === "override") {
    return value;
  }
  return null;
}

function confidenceBand(value: unknown): DevelopmentReportFact["confidenceBand"] {
  if (value === "high" || value === "medium" || value === "low" || value === "unknown") {
    return value;
  }
  return null;
}

/**
 * Read only the fields the development task is allowed to see.
 *
 * Media URLs, summaries, and measurements stay on the report row. They are
 * not copied onto the task.
 */
export function developmentFactsFromReports(
  reports: readonly ReportLike[],
): DevelopmentReportFact[] {
  const facts: DevelopmentReportFact[] = [];
  for (const report of reports) {
    if (report.sourceApp !== "gamespeed" && report.sourceApp !== "vanta") continue;
    if (report.processingStatus && report.processingStatus !== "accepted") continue;
    const occurredAt =
      report.occurredAt instanceof Date
        ? report.occurredAt.toISOString()
        : report.occurredAt;
    if (!occurredAt || Number.isNaN(Date.parse(occurredAt))) continue;

    const payload = isRecord(report.payload) ? report.payload : {};
    const attributes = isRecord(payload.attributes) ? payload.attributes : {};
    const confidence = isRecord(report.confidence) ? report.confidence : {};
    const consent = isRecord(report.consent) ? report.consent : {};
    const identity = report.identityStatus ?? "";
    const consentRevoked =
      consent.revoked === true ||
      (consent.athleteConsent === false && consent.guardianConsent === false);
    const conflicting = identity === "conflict";
    const linked = identity === "linked" && !consentRevoked && !conflicting;

    facts.push({
      sourceApp: report.sourceApp,
      occurredAt,
      linked,
      conflicting,
      consentRevoked,
      eventType: report.eventType,
      movementId:
        asString(attributes.movementId) ?? asString(attributes.movement_id),
      nextAction: nextActionOf(attributes.nextAction),
      requiresReview: attributes.requiresReview === true,
      publishedToAthlete:
        typeof attributes.publishedToAthlete === "boolean"
          ? attributes.publishedToAthlete
          : null,
      confidenceBand:
        confidenceBand(attributes.confidenceBand) ??
        confidenceBand(confidence.dataQuality),
    });
  }
  return facts;
}

export function safeGoalLabel(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().slice(0, 80);
  if (!trimmed || PRIVATE_GOAL.test(trimmed)) return null;
  return trimmed;
}

export function timingNoteForScheduleBarrier(active: boolean): string | null {
  return active ? SCHEDULE_TIMING_NOTE : null;
}

/**
 * Build constraints from saved rows without reading barrier titles.
 *
 * The title is intentionally not a parameter. A schedule or academic barrier
 * may only change the timing sentence.
 */
export function constraintsFromSavedRows(input: {
  guardianPresent: boolean;
  goals: readonly string[] | null;
  openBarrierDomains: readonly string[];
}): DevelopmentConstraints {
  const goal = input.goals?.find((item) => typeof item === "string") ?? null;
  const academicOrSchedule = input.openBarrierDomains.includes(
    "academic_life_stability",
  );
  return {
    actor: input.guardianPresent ? "athlete_with_guardian" : "athlete",
    timingNote: timingNoteForScheduleBarrier(academicOrSchedule),
    goalLabel: safeGoalLabel(goal),
  };
}

/** Coach, recruiter, sponsor, and operator views do not receive family timing. */
export function constraintsVisibleToRole(
  constraints: DevelopmentConstraints | null,
  role: StakeholderRole | null | undefined,
): DevelopmentConstraints | null {
  if (!constraints) return null;
  if (role === "athlete" || role === "parent" || role == null) return constraints;
  return {
    actor: "athlete",
    timingNote: null,
    goalLabel: null,
  };
}

function movementLabel(movementId: string | null): string {
  if (!movementId || movementId === FIRST_STEP_MOVEMENT_ID) {
    return "first-step acceleration";
  }
  return movementId.replace(/[_-]+/g, " ");
}

function byNewest(facts: readonly DevelopmentReportFact[]): DevelopmentReportFact[] {
  return [...facts].sort(
    (a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt),
  );
}

interface SourcePicture {
  usable: DevelopmentReportFact[];
  latest: DevelopmentReportFact | null;
  conflicting: boolean;
  freshness: HandoffEvidenceFreshness;
}

function pictureFromFacts(
  facts: readonly DevelopmentReportFact[],
  now: Date,
): SourcePicture {
  const conflicting = facts.some((fact) => fact.conflicting);
  const usable = byNewest(
    facts.filter((fact) => fact.linked && !fact.consentRevoked && !fact.conflicting),
  );
  const latest = usable[0] ?? null;
  if (conflicting && !latest) {
    return { usable, latest, conflicting: true, freshness: "conflicting" };
  }
  if (!latest) {
    return { usable, latest, conflicting, freshness: "missing" };
  }
  if (conflicting) {
    return { usable, latest, conflicting: true, freshness: "conflicting" };
  }
  const fresh = freshnessFromTimestamp(latest.occurredAt, now.getTime(), FRESHNESS_WINDOW_MS);
  return {
    usable,
    latest,
    conflicting: false,
    freshness: fresh === "current" ? "fresh" : "stale",
  };
}

function pictureFromConnectivity(
  source: ProjectedDevelopmentSource,
  sourceApp: "gamespeed" | "vanta",
): SourcePicture {
  if (source.reportCount <= 0 || !source.lastSuccessAt) {
    return { usable: [], latest: null, conflicting: false, freshness: "missing" };
  }
  const synthetic: DevelopmentReportFact = {
    sourceApp,
    occurredAt: source.lastSuccessAt,
    linked: true,
    conflicting: false,
    consentRevoked: false,
    eventType:
      sourceApp === "gamespeed"
        ? "gamespeed.round.completed"
        : "performance.assessment.completed",
    movementId: sourceApp === "vanta" ? FIRST_STEP_MOVEMENT_ID : null,
    nextAction: "advance",
    requiresReview: false,
    publishedToAthlete: true,
    confidenceBand: "high",
  };
  return {
    usable: [synthetic],
    latest: synthetic,
    conflicting: false,
    freshness: source.stale ? "stale" : "fresh",
  };
}

function uncertainty(freshness: HandoffEvidenceFreshness, sourceLabel: string): string {
  switch (freshness) {
    case "missing":
      return `No linked ${sourceLabel} report is on file. This is a starting measurement, not a comparison, and a self-reported return is not completion.`;
    case "stale":
      return `The latest linked ${sourceLabel} report is older than 14 days, so it is not current evidence.`;
    case "conflicting":
      return `Reports for ${sourceLabel} disagree, or an identity conflict is unresolved. Neither side is treated as verified completion.`;
    case "fresh":
      return `The latest linked ${sourceLabel} report is inside the 14-day window. It is source-attested evidence, not a lab measurement or a recruiting score.`;
  }
}

function evidenceFor(
  sourceLabel: string,
  picture: SourcePicture,
  actor: HandoffActor,
): HandoffEvidence {
  const observed =
    picture.latest?.occurredAt ??
    null;
  return {
    sourceLabel,
    observedAt: picture.freshness === "missing" ? null : observed,
    freshness: picture.freshness,
    uncertainty: uncertainty(picture.freshness, sourceLabel),
    actor,
  };
}

function historyFrom(
  picture: SourcePicture,
  label: string,
  now: Date,
): DevelopmentHistoryEntry[] {
  return picture.usable.map((fact) => {
    const latestStanding =
      fact === picture.latest
        ? picture.freshness === "fresh"
          ? "verified"
          : "stale"
        : null;
    const fresh = freshnessFromTimestamp(
      fact.occurredAt,
      now.getTime(),
      FRESHNESS_WINDOW_MS,
    );
    return {
      id: `${fact.sourceApp}:${fact.occurredAt}:${fact.movementId ?? fact.eventType}`,
      provider: fact.sourceApp,
      label,
      observedAt: fact.occurredAt,
      standing: latestStanding ?? (fresh === "current" ? "verified" : "stale"),
    };
  });
}

function withGoal(reason: string, goalLabel: string | null): string {
  if (!goalLabel) return reason;
  return `${reason} This supports a goal you already saved: ${goalLabel}. It does not change this task.`;
}

function vantaNeedsCorrection(fact: DevelopmentReportFact): boolean {
  return fact.eventType === "performance.form_flagged" || fact.nextAction === "retry";
}

function vantaNeedsRecapture(fact: DevelopmentReportFact): boolean {
  if (fact.confidenceBand === "low") return true;
  if (fact.requiresReview) return true;
  if (fact.nextAction === "review") return true;
  if (fact.publishedToAthlete === false) return true;
  return false;
}

function vantaIsProof(fact: DevelopmentReportFact): boolean {
  if (vantaNeedsCorrection(fact) || vantaNeedsRecapture(fact)) return false;
  if (fact.eventType === "performance.form_flagged") return false;
  if (fact.nextAction === "advance" || fact.nextAction === "override") return true;
  return (
    fact.nextAction === null &&
    fact.publishedToAthlete === true &&
    fact.confidenceBand !== "low" &&
    fact.confidenceBand !== "unknown"
  );
}

export function selectDevelopmentTask(input: {
  gamespeed: ProjectedDevelopmentSource;
  vanta: ProjectedDevelopmentSource;
  reports?: readonly DevelopmentReportFact[] | null;
  constraints?: DevelopmentConstraints | null;
  vantaActivity?: ConcreteActivity | null;
  now?: Date;
}): DevelopmentTaskDecision {
  const now = input.now ?? new Date();
  const constraints = input.constraints ?? null;
  const actor = constraints?.actor ?? "athlete";
  const timingNote = constraints?.timingNote ?? null;
  const goalLabel = constraints?.goalLabel ?? null;
  const reports = input.reports;

  const gamespeedPicture =
    reports == null
      ? pictureFromConnectivity(input.gamespeed, "gamespeed")
      : pictureFromFacts(
          reports.filter((fact) => fact.sourceApp === "gamespeed"),
          now,
        );
  const vantaPicture =
    reports == null
      ? pictureFromConnectivity(input.vanta, "vanta")
      : pictureFromFacts(
          reports.filter((fact) => fact.sourceApp === "vanta"),
          now,
        );

  const history = [
    ...historyFrom(gamespeedPicture, "GameSpeed baseline", now),
    ...historyFrom(
      vantaPicture,
      `${movementLabel(vantaPicture.latest?.movementId ?? null)} assessment`,
      now,
    ),
  ];

  const apply = (
    draft: Omit<DevelopmentTaskDraft, "timingNote" | "verifiedHistory">,
    suppressOther: DevelopmentTaskDecision["suppressed"][number],
  ): DevelopmentTaskDecision => ({
    draft: {
      ...draft,
      activity: {
        ...draft.activity,
        reason: withGoal(draft.activity.reason, goalLabel),
        estimatedTime: draft.activity.estimatedTime ?? null,
      },
      timingNote,
      verifiedHistory: history,
    },
    suppressed: [suppressOther],
    history,
  });

  if (gamespeedPicture.freshness === "missing") {
    return apply(
      {
        provider: "gamespeed",
        taskType: "baseline_measurement",
        activity: {
          taskLabel: "Run your GameSpeed baseline",
          reason:
            "You have no decision-speed or reaction measurement yet, so nothing you do later has a starting point to be compared against. A baseline is the cheapest way to make your own progress readable. This is a starting measurement, not independently verified game performance.",
          completionDefinition:
            "You have finished the baseline round in GameSpeed and can see your own score on its results screen. Saying you finished, or coming back to this tab, does not complete it. A signed report linked to your consented account does.",
          estimatedTime: "10 minutes",
        },
        evidence: evidenceFor("GameSpeed", gamespeedPicture, actor),
        manualFallback:
          "Open GameSpeed on your own device and run the baseline round there. Write your score down — you can add it to Athlete Houze yourself, and it is still a real starting point even though it did not arrive automatically.",
      },
      {
        provider: "vanta",
        reason: "not_the_development_task",
        detail:
          "A GameSpeed baseline is not on file, so a Vanta assessment is not the next development task.",
      },
    );
  }

  if (
    gamespeedPicture.freshness === "stale" ||
    gamespeedPicture.freshness === "conflicting"
  ) {
    const which =
      gamespeedPicture.freshness === "conflicting" ? "conflicting" : "stale";
    return apply(
      {
        provider: "gamespeed",
        taskType: "recapture_review",
        activity: {
          taskLabel:
            which === "conflicting"
              ? "Review your GameSpeed baseline"
              : "Recapture your GameSpeed baseline",
          reason: `The GameSpeed result on file is ${which} and is not current evidence. The next task is one new baseline round. ${GAMESPEED_NOT_GAME_PERFORMANCE}`,
          completionDefinition:
            "GameSpeed shows a new baseline round dated today. A self-reported return does not replace that round, and the older result stays history rather than current completion.",
          estimatedTime: "10 minutes",
        },
        evidence: evidenceFor("GameSpeed", gamespeedPicture, actor),
        manualFallback:
          "Open GameSpeed on your own device and run one new baseline round. Write the score and the date down, then come back to this page. Athlete Houze counts it only after a signed report is linked to your consented account.",
      },
      {
        provider: "vanta",
        reason: "not_the_development_task",
        detail:
          "GameSpeed evidence is stale or conflicting, so the next task stays on that recapture. Vanta is not inferred from it.",
      },
    );
  }

  const vantaLatest = vantaPicture.latest;
  const vantaName = movementLabel(
    vantaLatest?.movementId ?? FIRST_STEP_MOVEMENT_ID,
  );

  if (vantaPicture.freshness === "missing") {
    const supplied = input.vantaActivity;
    const suppliedReason = supplied
      ? /not independently verified/i.test(supplied.reason)
        ? supplied.reason
        : `${supplied.reason} ${GAMESPEED_NOT_GAME_PERFORMANCE}`
      : null;
    return apply(
      {
        provider: "vanta",
        taskType: "assessment_activity",
        activity: supplied
          ? { ...supplied, reason: suppliedReason ?? supplied.reason }
          : {
          taskLabel: "Film one first-step acceleration assessment",
          reason: `A fresh GameSpeed baseline is on file. ${GAMESPEED_NOT_GAME_PERFORMANCE} The next measurement is one valid first-step acceleration assessment in Vanta.`,
          completionDefinition:
            "Vanta shows one reviewed first-step acceleration result published to you. A self-reported return does not finish this. A signed report linked to your consented account does.",
          estimatedTime: "15 minutes",
        },
        evidence: evidenceFor("Vanta", vantaPicture, actor),
        manualFallback:
          "Open Vanta on your own device, choose first-step acceleration, and film one side-view attempt. Note the date and come back to this page. Athlete Houze counts it only after a signed report is linked to your consented account. Saying you finished does not.",
      },
      {
        provider: "gamespeed",
        reason: "already_done",
        detail:
          "A fresh linked GameSpeed baseline is on file, so the baseline is no longer the development task.",
      },
    );
  }

  if (
    vantaPicture.freshness === "stale" ||
    vantaPicture.freshness === "conflicting" ||
    (vantaLatest && vantaNeedsRecapture(vantaLatest) && !vantaNeedsCorrection(vantaLatest))
  ) {
    const which =
      vantaPicture.freshness === "conflicting"
        ? "conflicting"
        : vantaPicture.freshness === "stale"
          ? "stale"
          : "not usable";
    return apply(
      {
        provider: "vanta",
        taskType: "recapture_review",
        activity: {
          taskLabel: `Recapture one ${vantaName} assessment`,
          reason: `The ${vantaName} evidence on file is ${which}. Film one clearer attempt of that movement. No score is invented from a clip that needs review. ${GAMESPEED_NOT_GAME_PERFORMANCE}`,
          completionDefinition: `Vanta publishes a newer linked ${vantaName} result that is not another recapture request. Coming back to this tab is not that result.`,
          estimatedTime: "15 minutes",
        },
        evidence:
          which === "not usable"
            ? {
                ...evidenceFor("Vanta", vantaPicture, actor),
                uncertainty:
                  "The latest linked Vanta report is dated inside the window, but it is not a usable proof. No score is invented from it.",
              }
            : evidenceFor("Vanta", vantaPicture, actor),
        manualFallback: `Open Vanta on your own device and film one clearer ${vantaName} attempt from the side. Note the date. A self-reported return does not complete this.`,
      },
      {
        provider: "gamespeed",
        reason: "already_done",
        detail: "GameSpeed already has a fresh baseline. The development task is the Vanta recapture.",
      },
    );
  }

  if (vantaLatest && vantaNeedsCorrection(vantaLatest)) {
    return apply(
      {
        provider: "vanta",
        taskType: "correction_retry",
        activity: {
          taskLabel: `Retry one ${vantaName} attempt`,
          reason: `A reviewed Vanta finding says ${vantaName} needs a correction. The next task is one retry of that movement, not a new program. ${GAMESPEED_NOT_GAME_PERFORMANCE}`,
          completionDefinition: `Vanta publishes a newer linked ${vantaName} result for this retry. Saying you finished does not publish it.`,
          estimatedTime: "15 minutes",
        },
        evidence: evidenceFor("Vanta", vantaPicture, actor),
        manualFallback: `Open Vanta on your own device and film one retry of ${vantaName}. Use the cue from the reviewed attempt. Come back to this page after the signed report is linked. A self-reported return does not complete it.`,
      },
      {
        provider: "gamespeed",
        reason: "already_done",
        detail: "GameSpeed already has a fresh baseline. The development task is the Vanta correction.",
      },
    );
  }

  if (vantaLatest && vantaIsProof(vantaLatest) && vantaPicture.freshness === "fresh") {
    return {
      draft: null,
      suppressed: [
        {
          provider: "gamespeed",
          reason: "already_done",
          detail: "A fresh GameSpeed baseline is already linked.",
        },
        {
          provider: "vanta",
          reason: "already_done",
          detail: "A fresh reviewed Vanta proof is already linked. No correction is outstanding.",
        },
      ],
      history,
    };
  }

  return apply(
    {
      provider: "vanta",
      taskType: "recapture_review",
      activity: {
        taskLabel: `Review one ${vantaName} assessment`,
        reason: `The latest ${vantaName} report is on file but it is not a verified proof. Review or recapture that movement. No score is filled in for you.`,
        completionDefinition:
          "A newer linked Vanta result is the completion. A self-reported return is not.",
        estimatedTime: "15 minutes",
      },
      evidence: evidenceFor("Vanta", vantaPicture, actor),
      manualFallback: `Open Vanta on your own device and review the latest ${vantaName} attempt, or film one clearer one. Write the date down.`,
    },
    {
      provider: "gamespeed",
      reason: "already_done",
      detail: "GameSpeed baseline is already on file.",
    },
  );
}

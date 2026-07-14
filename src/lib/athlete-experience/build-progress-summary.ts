/**
 * Athlete Progress summary — 7d / 30d deltas from existing signals.
 * No fictional live counters; empty windows stay honest.
 */

export interface ProgressWindowDelta {
  windowDays: 7 | 30;
  label: string;
  completedActions: number;
  evidenceAdded: number;
  schoolMovement: number;
  stakeholderInvolvement: number;
  journeyChanges: number;
  engagementEvidence: number;
  summaryText: string;
}

export interface AthleteProgressSummaryModel {
  windows: [ProgressWindowDelta, ProgressWindowDelta];
  totals: {
    completedActions: number;
    evidenceAdded: number;
    schoolMovement: number;
    stakeholderInvolvement: number;
    journeyChanges: number;
    engagementEvidence: number;
  };
  empty: boolean;
  honestyNote: string;
}

export interface ProgressEvidenceEvent {
  id: string;
  occurredAt: string;
  kind:
    | "action_completed"
    | "evidence_added"
    | "school_moved"
    | "stakeholder"
    | "journey_change"
    | "engagement";
}

function withinDays(iso: string, now: Date, days: number): boolean {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return false;
  const ms = days * 24 * 60 * 60 * 1000;
  return now.getTime() - t <= ms && t <= now.getTime() + 60_000;
}

function countWindow(
  events: ProgressEvidenceEvent[],
  now: Date,
  days: 7 | 30,
): ProgressWindowDelta {
  const inWindow = events.filter((e) => withinDays(e.occurredAt, now, days));
  const completedActions = inWindow.filter((e) => e.kind === "action_completed").length;
  const evidenceAdded = inWindow.filter((e) => e.kind === "evidence_added").length;
  const schoolMovement = inWindow.filter((e) => e.kind === "school_moved").length;
  const stakeholderInvolvement = inWindow.filter((e) => e.kind === "stakeholder").length;
  const journeyChanges = inWindow.filter((e) => e.kind === "journey_change").length;
  const engagementEvidence = inWindow.filter((e) => e.kind === "engagement").length;
  const total =
    completedActions +
    evidenceAdded +
    schoolMovement +
    stakeholderInvolvement +
    journeyChanges +
    engagementEvidence;

  return {
    windowDays: days,
    label: `${days}-day change`,
    completedActions,
    evidenceAdded,
    schoolMovement,
    stakeholderInvolvement,
    journeyChanges,
    engagementEvidence,
    summaryText:
      total === 0
        ? `No recorded progress events in the last ${days} days.`
        : `Last ${days} days: ${completedActions} actions, ${evidenceAdded} evidence, ${schoolMovement} school moves, ${stakeholderInvolvement} support touches, ${journeyChanges} Journey changes, ${engagementEvidence} engagement evidence.`,
  };
}

export function buildAthleteProgressSummary(input: {
  events: ProgressEvidenceEvent[];
  now?: Date;
}): AthleteProgressSummaryModel {
  const now = input.now ?? new Date();
  const events = input.events ?? [];
  const w7 = countWindow(events, now, 7);
  const w30 = countWindow(events, now, 30);

  const totals = {
    completedActions: events.filter((e) => e.kind === "action_completed").length,
    evidenceAdded: events.filter((e) => e.kind === "evidence_added").length,
    schoolMovement: events.filter((e) => e.kind === "school_moved").length,
    stakeholderInvolvement: events.filter((e) => e.kind === "stakeholder").length,
    journeyChanges: events.filter((e) => e.kind === "journey_change").length,
    engagementEvidence: events.filter((e) => e.kind === "engagement").length,
  };

  const empty = events.length === 0;

  return {
    windows: [w7, w30],
    totals,
    empty,
    honestyNote:
      "Progress reflects recorded board, Journey, and support-team events only. Empty windows mean no events yet — not a commitment score.",
  };
}

/** Helpers to project common session/support/journey signals into events. */
export function progressEventsFromSignals(input: {
  trackerUpdatedAt?: string | null;
  trackerDoneDayIds?: string[];
  verificationCount?: number;
  verificationAt?: string | null;
  schoolStatusUpdates?: Array<{ id: string; updatedAt: string }>;
  supportCheckInAts?: string[];
  journeyDecisionAts?: Array<{ id: string; at: string }>;
  engagementAts?: string[];
}): ProgressEvidenceEvent[] {
  const events: ProgressEvidenceEvent[] = [];
  const trackerAt = input.trackerUpdatedAt ?? new Date().toISOString();

  for (const dayId of input.trackerDoneDayIds ?? []) {
    events.push({
      id: `tracker-${dayId}`,
      occurredAt: trackerAt,
      kind: "action_completed",
    });
  }

  if ((input.verificationCount ?? 0) > 0) {
    events.push({
      id: "verifications",
      occurredAt: input.verificationAt ?? trackerAt,
      kind: "evidence_added",
    });
  }

  for (const s of input.schoolStatusUpdates ?? []) {
    events.push({
      id: `school-${s.id}`,
      occurredAt: s.updatedAt,
      kind: "school_moved",
    });
  }

  for (const [i, at] of (input.supportCheckInAts ?? []).entries()) {
    events.push({
      id: `support-${i}`,
      occurredAt: at,
      kind: "stakeholder",
    });
  }

  for (const j of input.journeyDecisionAts ?? []) {
    events.push({
      id: `journey-${j.id}`,
      occurredAt: j.at,
      kind: "journey_change",
    });
  }

  for (const [i, at] of (input.engagementAts ?? []).entries()) {
    events.push({
      id: `eng-${i}`,
      occurredAt: at,
      kind: "engagement",
    });
  }

  return events;
}

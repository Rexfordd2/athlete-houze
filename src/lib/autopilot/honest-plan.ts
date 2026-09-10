import type { AthleteGraphContext } from "@/lib/athlete-graph/types";

/** Schema default archetype is not evidence that a role was recorded. */
const UNKNOWN_ARCHETYPE = new Set(["", "athlete"]);

export type TrainingGuidanceState =
  | "approved"
  | "suggested"
  | "needs_review"
  | "needs_information";

export function knownPosition(graph: AthleteGraphContext): string | null {
  const code = graph.athlete?.positionCode?.trim();
  return code ? code : null;
}

export function knownSport(graph: AthleteGraphContext): string | null {
  const sport = graph.athlete?.primarySport?.trim();
  return sport ? sport : null;
}

export function knownArchetype(graph: AthleteGraphContext): string | null {
  const archetype = graph.archetype?.trim();
  if (!archetype || UNKNOWN_ARCHETYPE.has(archetype.toLowerCase())) {
    return null;
  }
  return archetype;
}

export function recordedSessionsThisWeek(
  graph: AthleteGraphContext,
  now = new Date(),
): number {
  const weekAgo = new Date(now);
  weekAgo.setDate(weekAgo.getDate() - 7);
  return graph.performance.trainingSessions.filter((session) => {
    const at = session.scheduledAt ?? session.createdAt;
    return at instanceof Date && at >= weekAgo;
  }).length;
}

export function identityPhrase(graph: AthleteGraphContext): string {
  const parts = [graph.displayName];
  const position = knownPosition(graph);
  if (position) parts.push(position);
  if (graph.gradYear) parts.push(String(graph.gradYear));
  return parts.join(" · ");
}

export function planGuidanceLabel(plan: {
  approvalStatus: string;
  humanReviewRequired: boolean;
}): { state: TrainingGuidanceState; label: string } {
  if (plan.approvalStatus === "approved") {
    return {
      state: "approved",
      label: "Reviewed by a coach or operator — not a talent grade",
    };
  }
  if (plan.humanReviewRequired || plan.approvalStatus === "needs_review") {
    return {
      state: "needs_review",
      label: "Needs coach review before this is a workout to perform",
    };
  }
  if (plan.approvalStatus === "rejected") {
    return {
      state: "needs_information",
      label: "Needs more information before a specific workout is assigned",
    };
  }
  return {
    state: "suggested",
    label: "Suggested from saved profile notes — not a talent grade or college forecast",
  };
}

export function planningTrainingMission(graph: AthleteGraphContext): {
  whatToTrain: string;
  whyItMatters: string;
  howToTrainIt: string;
  playStyleConnection: string;
  expectedOutcome: string;
} {
  const position = knownPosition(graph);
  const sport = knownSport(graph) ?? "your sport";
  const focus =
    graph.weaknesses[0]?.trim() ||
    graph.goals[0]?.trim() ||
    (position ? `${position} preparation` : "the next practice");

  return {
    whatToTrain: "Plan today's training with a coach or parent",
    whyItMatters: `A useful next step for ${identityPhrase(graph)} starts from saved notes, not a guessed workout.`,
    howToTrainIt:
      "Write one focus, available time, and any pain or injury questions. Do not perform an unreviewed prescription. Skip any drill that hurts.",
    playStyleConnection: knownArchetype(graph)
      ? `Saved play-style notes: ${knownArchetype(graph)}`
      : "Play-style fit is unknown until it is saved on your profile.",
    expectedOutcome: `A written ${sport} plan for ${focus} that a coach can review. Completing this records the planning step, not a measured workout.`,
  };
}

export function honestHowToTrain(input: {
  drills: string[];
  durationMinutes: number;
  needsReview: boolean;
}): string {
  const drills = input.drills.filter((drill) => drill.trim().length > 0);
  const drillText = drills.length > 0 ? drills.join(" → ") : "No approved drill list is saved yet";
  if (input.needsReview) {
    return `${drillText}. This is suggested guidance — wait for coach review before treating it as a workout.`;
  }
  if (!(input.durationMinutes > 0)) {
    return drillText;
  }
  return `${drillText} (planned ${input.durationMinutes} min — not an observed duration)`;
}

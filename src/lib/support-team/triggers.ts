import type { AthleteDataVisibility } from "@/db/schema/athlete-graph";
import type {
  CheckInSignals,
  SupportCheckInRequest,
  SupportStakeholderLink,
  SupportTeamState,
} from "./types";

export interface ProposedCheckInRequest {
  kind: SupportCheckInRequest["kind"];
  triggerKey: string;
  visibility: AthleteDataVisibility;
  stakeholderLinkId: string | null;
  dueAt: string | null;
  metadata: Record<string, unknown>;
}

function activeByRole(
  links: SupportStakeholderLink[],
  role: SupportStakeholderLink["role"],
): SupportStakeholderLink | undefined {
  return links.find((l) => l.status === "active" && l.role === role);
}

function daysFromNow(days: number, now: Date): string {
  const d = new Date(now.getTime());
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

/**
 * Trigger check-in requests only when relevant — never weekly spam for every role.
 */
export function decideSupportCheckInRequests(
  state: SupportTeamState,
  signals: CheckInSignals,
  now: Date = new Date(),
): ProposedCheckInRequest[] {
  const openKeys = new Set(
    state.requests.filter((r) => r.status === "open").map((r) => r.triggerKey),
  );
  const proposed: ProposedCheckInRequest[] = [];

  const push = (item: ProposedCheckInRequest) => {
    if (openKeys.has(item.triggerKey)) return;
    openKeys.add(item.triggerKey);
    proposed.push(item);
  };

  // Athlete weekly story only when overdue review / barrier / film gap
  if (
    signals.filmGap ||
    (signals.openBarrierDomains && signals.openBarrierDomains.length > 0) ||
    (signals.overdueReviewDays != null && signals.overdueReviewDays >= 7)
  ) {
    push({
      kind: "athlete_checkin",
      triggerKey: "athlete_relevant_checkin",
      visibility: "support_team",
      stakeholderLinkId: null,
      dueAt: daysFromNow(3, now),
      metadata: {
        reason: signals.filmGap
          ? "film_gap"
          : signals.openBarrierDomains?.length
            ? "open_barrier"
            : "overdue_review",
      },
    });
  }

  const guardian = activeByRole(state.links, "guardian");
  if (
    guardian &&
    (signals.academicFloorActive ||
      signals.shareEscalationPending ||
      (state.isYouth &&
        signals.openBarrierDomains?.includes("academic_life_stability")))
  ) {
    push({
      kind: "parent_pulse",
      triggerKey: "parent_pulse_relevant",
      visibility: "athlete_and_guardian",
      stakeholderLinkId: guardian.id,
      dueAt: daysFromNow(7, now),
      metadata: {
        reason: signals.shareEscalationPending
          ? "before_share"
          : "academic_or_logistics",
      },
    });
  }

  const coach = activeByRole(state.links, "coach");
  if (coach && (signals.coachVerifyNeeded || signals.labAwaitingConfirm)) {
    push({
      kind: "coach_verification",
      triggerKey: "coach_verification_needed",
      visibility: "coach_relevant",
      stakeholderLinkId: coach.id,
      dueAt: daysFromNow(14, now),
      metadata: {
        reason: signals.labAwaitingConfirm ? "lab_confirm" : "verify_claim",
      },
    });
  }

  const trainer = activeByRole(state.links, "trainer");
  if (trainer && signals.recoveryFloorActive) {
    push({
      kind: "trainer_checkin",
      triggerKey: "trainer_recovery_floor",
      visibility: "support_team",
      stakeholderLinkId: trainer.id,
      dueAt: daysFromNow(7, now),
      metadata: { reason: "recovery_floor" },
    });
  }

  return proposed;
}

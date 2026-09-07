import type { AthleteGraphDomain } from "@/db/schema/athlete-graph";
import {
  stakeholderRoleLabel,
  type SupportCheckIn,
  type SupportCheckInRequest,
  type SupportStakeholderLink,
} from "./types";

/**
 * Printable family view built from records that already exist.
 *
 * Nothing here depends on a Proof Sprint purchase: a family with no sprint
 * still gets their real team roster, review cadence, open asks, and recorded
 * barriers. Every line is traceable to a saved row, and an empty section says
 * it is empty rather than filling in a placeholder.
 */

const DAY_MS = 86_400_000;

const CHECK_IN_KIND_LABEL: Record<string, string> = {
  athlete_checkin: "Athlete check-in",
  parent_pulse: "Parent pulse",
  coach_verification: "Coach verification",
  trainer_checkin: "Trainer check-in",
  operator_review: "Operator review",
};

const DOMAIN_LABEL: Record<AthleteGraphDomain, string> = {
  physical_capacity: "Physical capacity",
  movement_quality: "Movement quality",
  game_processing: "Game processing",
  sport_skill_iq: "Sport skill IQ",
  recovery_availability: "Recovery and availability",
  mindset_behavior: "Mindset and behavior",
  academic_life_stability: "Academic and life stability",
  opportunity_identity: "Opportunity and identity",
};

/**
 * Why a request was raised, in words a parent or coach can act on. The keys
 * themselves are internal identifiers written for the trigger rules, so an
 * unrecognized one returns null and the caller says nothing rather than
 * printing `coach_verification_needed` at a family.
 */
const CHECK_IN_TRIGGER_REASON: Record<string, string> = {
  athlete_relevant_checkin: "Film, a barrier, or an overdue review needs an update",
  parent_pulse_relevant: "A parent answer is needed before the next step",
  coach_verification_needed: "A claim is waiting on a coach to confirm it",
  trainer_recovery_floor: "Recovery is limiting training right now",
};

export function checkInKindLabel(kind: string): string {
  return CHECK_IN_KIND_LABEL[kind] ?? kind.replaceAll("_", " ");
}

export function checkInTriggerReason(triggerKey: string): string | null {
  return CHECK_IN_TRIGGER_REASON[triggerKey] ?? null;
}

export function domainLabel(domain: string): string {
  return DOMAIN_LABEL[domain as AthleteGraphDomain] ?? domain.replaceAll("_", " ");
}

export interface FamilySummaryModel {
  athleteDisplayName: string;
  generatedAt: string;
  isYouth: boolean;
  youthExplanation: string;
  members: Array<{ roleLabel: string; status: string; displayLabel: string | null }>;
  lastCheckInAt: string | null;
  daysSinceLastCheckIn: number | null;
  openAsks: Array<{ label: string; dueAt: string | null }>;
  recentCheckIns: Array<{
    id: string;
    kindLabel: string;
    submittedAt: string;
    lines: Array<{ label: string; value: string }>;
  }>;
  openBarrierDomains: string[];
  signalReasons: string[];
  provenanceNote: string;
}

function humanizeKey(key: string): string {
  const spaced = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replaceAll("_", " ")
    .toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function payloadLines(
  payload: unknown,
): Array<{ label: string; value: string }> {
  if (!payload || typeof payload !== "object") return [];
  return Object.entries(payload as Record<string, unknown>)
    .filter(([, value]) => typeof value === "string" && value.trim().length > 0)
    .slice(0, 6)
    .map(([key, value]) => ({
      label: humanizeKey(key),
      value: String(value).trim(),
    }));
}

export function buildFamilySummary(input: {
  athleteDisplayName: string;
  isYouth: boolean;
  youthExplanation: string;
  members: readonly SupportStakeholderLink[];
  openRequests: readonly SupportCheckInRequest[];
  checkIns: readonly SupportCheckIn[];
  openBarrierDomains: readonly string[];
  signalReasons: readonly string[];
  now?: Date;
}): FamilySummaryModel {
  const now = input.now ?? new Date();
  const recent = [...input.checkIns]
    .sort(
      (a, b) =>
        new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime(),
    )
    .slice(0, 5);

  const lastCheckInAt = recent[0]?.submittedAt ?? null;
  const daysSinceLastCheckIn = lastCheckInAt
    ? Math.max(
        0,
        Math.floor((now.getTime() - new Date(lastCheckInAt).getTime()) / DAY_MS),
      )
    : null;

  return {
    athleteDisplayName: input.athleteDisplayName.trim() || "Athlete",
    generatedAt: now.toISOString(),
    isYouth: input.isYouth,
    youthExplanation: input.youthExplanation,
    members: input.members
      .filter((link) => link.status !== "revoked")
      .map((link) => ({
        roleLabel: stakeholderRoleLabel(link.role),
        status: link.status,
        displayLabel: link.displayLabel,
      })),
    lastCheckInAt,
    daysSinceLastCheckIn,
    openAsks: input.openRequests
      .filter((request) => request.status === "open")
      .map((request) => ({
        label: checkInKindLabel(request.kind),
        dueAt: request.dueAt,
      })),
    recentCheckIns: recent.map((checkIn) => ({
      id: checkIn.id,
      kindLabel: checkInKindLabel(checkIn.kind),
      submittedAt: checkIn.submittedAt,
      lines: payloadLines(checkIn.payload),
    })),
    openBarrierDomains: input.openBarrierDomains.map(domainLabel),
    signalReasons: [...input.signalReasons],
    provenanceNote:
      "Every line here comes from a record saved in this athlete's workspace. Nothing is projected, scored, or purchased.",
  };
}

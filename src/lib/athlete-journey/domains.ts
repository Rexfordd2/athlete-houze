import type { AthleteGraphDomain } from "@/db/schema/athlete-graph";
import { ATHLETE_GRAPH_DOMAINS } from "@/lib/athlete-graph/visibility";

export const JOURNEY_DOMAIN_LABELS: Record<AthleteGraphDomain, string> = {
  physical_capacity: "Physical Capacity",
  movement_quality: "Movement Quality",
  game_processing: "Game Processing",
  sport_skill_iq: "Sport Skill and IQ",
  recovery_availability: "Recovery and Availability",
  mindset_behavior: "Mindset and Behavior",
  academic_life_stability: "Academic and Life Stability",
  opportunity_identity: "Opportunity and Identity",
};

export const JOURNEY_DOMAIN_ONBOARDING: Record<AthleteGraphDomain, string> = {
  physical_capacity:
    "Add a confirmed measurable (height, weight, vertical, or forty) when you have it — no zero scores until evidence exists.",
  movement_quality:
    "Capture a coach or trainer movement note when available. Empty means not assessed yet.",
  game_processing:
    "Log a film or walkthrough note about decision speed when you have evidence.",
  sport_skill_iq:
    "Add position craft notes or start a Strategy Lab experiment when foundations are clear.",
  recovery_availability:
    "Track sleep or session availability only with real logs — never invent readiness scores.",
  mindset_behavior:
    "Share weekly habit or communication notes so consistency has context.",
  academic_life_stability:
    "Add GPA band or transcript status when ready — skip is allowed; blank is not a zero.",
  opportunity_identity:
    "Set film status and proof readiness so recruiting actions stay honest.",
};

export function allJourneyDomains(): readonly AthleteGraphDomain[] {
  return ATHLETE_GRAPH_DOMAINS;
}

export function journeyDomainLabel(domain: AthleteGraphDomain): string {
  return JOURNEY_DOMAIN_LABELS[domain];
}

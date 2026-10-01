import type { AthleteRelationshipType } from "@/db/schema";
import type { GraphAudience } from "./visibility";

export const ATHLETE_GRAPH_TABS = [
  { id: "profile", label: "Profile" },
  { id: "sources", label: "Sources" },
  { id: "evidence", label: "Evidence" },
  { id: "progress", label: "Progress" },
] as const;

export type AthleteGraphTabId = (typeof ATHLETE_GRAPH_TABS)[number]["id"];

export function resolveAthleteGraphTab(value: unknown): AthleteGraphTabId {
  return ATHLETE_GRAPH_TABS.some((tab) => tab.id === value)
    ? (value as AthleteGraphTabId)
    : "profile";
}

/**
 * Graph read scopes follow the caller's stored relationship, so a linked coach
 * reads `coach_relevant` rows and never the athlete's private ones.
 */
const RELATIONSHIP_GRAPH_AUDIENCES: Record<AthleteRelationshipType, GraphAudience> = {
  athlete_self: "athlete_self",
  guardian: "guardian",
  coach: "coach",
  trainer: "trainer",
  authorized_operator: "operator",
};

export function graphAudienceForRelationship(
  relationshipType: AthleteRelationshipType | null | undefined,
): GraphAudience {
  if (!relationshipType) return "coach";
  return RELATIONSHIP_GRAPH_AUDIENCES[relationshipType] ?? "coach";
}

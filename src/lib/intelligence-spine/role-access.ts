import type { StakeholderRole } from "./contract";

/**
 * Single field-access table for every Intelligence projection.
 *
 * Passport fields, evidence-graph nodes, and report metadata all resolve to one
 * of these keys, so a role can never read a category through one projection
 * that it is denied in another.
 */
export const INTELLIGENCE_FIELD_KEYS = [
  "performance_summary",
  "achievements",
  "recruiting_profile",
  "portfolio",
  "brand_metrics",
  "nil_readiness",
  "goals",
  "gamespeed_practice",
] as const;

export type IntelligenceFieldKey = (typeof INTELLIGENCE_FIELD_KEYS)[number];

export const ROLE_FIELD_ACCESS: Record<StakeholderRole, Set<string>> = {
  athlete: new Set([
    "performance_summary",
    "achievements",
    "recruiting_profile",
    "portfolio",
    "brand_metrics",
    "nil_readiness",
    "goals",
    "gamespeed_practice",
  ]),
  parent: new Set([
    "performance_summary",
    "achievements",
    "recruiting_profile",
    "nil_readiness",
    "goals",
    "gamespeed_practice",
  ]),
  coach: new Set([
    "performance_summary",
    "achievements",
    "recruiting_profile",
    "goals",
    "gamespeed_practice",
  ]),
  recruiter: new Set([
    "performance_summary",
    "achievements",
    "recruiting_profile",
    "portfolio",
    "gamespeed_practice",
  ]),
  sponsor: new Set(["portfolio", "brand_metrics", "nil_readiness", "achievements"]),
  administrator: new Set([
    "performance_summary",
    "achievements",
    "recruiting_profile",
    "portfolio",
    "brand_metrics",
    "nil_readiness",
    "goals",
    "gamespeed_practice",
  ]),
};

export function canRoleReadField(role: StakeholderRole, field: string): boolean {
  return ROLE_FIELD_ACCESS[role].has(field);
}

/** True only for roles that may read every category. Used to fail closed. */
export function hasFullFieldAccess(role: StakeholderRole): boolean {
  return INTELLIGENCE_FIELD_KEYS.every((key) => canRoleReadField(role, key));
}

/** Evidence-graph node ids, as built by `buildAthleteGraphFromReports`. */
export const GRAPH_NODE_FIELD_KEYS: Record<string, IntelligenceFieldKey> = {
  movement_performance: "performance_summary",
  training_consistency: "performance_summary",
  form_risk: "performance_summary",
  recruiting_signal: "recruiting_profile",
  nil_readiness: "nil_readiness",
  brand_portfolio: "portfolio",
  gamespeed_practice: "gamespeed_practice",
};

export function canRoleReadGraphNode(role: StakeholderRole, nodeId: string): boolean {
  const field = GRAPH_NODE_FIELD_KEYS[nodeId];
  // An unmapped node is withheld from every partially scoped role.
  if (!field) return hasFullFieldAccess(role);
  return canRoleReadField(role, field);
}

/*
 * Ordered so the most specific event prefix wins: an achievement report is
 * `achievements`, not the broader `recruiting_profile`.
 */
const EVENT_FIELD_RULES: Array<{ prefix: string; field: IntelligenceFieldKey }> = [
  { prefix: "gamespeed.", field: "gamespeed_practice" },
  { prefix: "recruiting.achievement", field: "achievements" },
  { prefix: "performance.", field: "performance_summary" },
  { prefix: "recruiting.", field: "recruiting_profile" },
  { prefix: "athlete.profile", field: "recruiting_profile" },
  { prefix: "nil.", field: "nil_readiness" },
  { prefix: "portfolio.", field: "portfolio" },
  { prefix: "brand.", field: "brand_metrics" },
];

export function intelligenceFieldForEventType(
  eventType: string,
): IntelligenceFieldKey | null {
  return EVENT_FIELD_RULES.find((rule) => eventType.startsWith(rule.prefix))?.field ?? null;
}

export function canRoleReadEventType(role: StakeholderRole, eventType: string): boolean {
  const field = intelligenceFieldForEventType(eventType);
  if (!field) return hasFullFieldAccess(role);
  return canRoleReadField(role, field);
}

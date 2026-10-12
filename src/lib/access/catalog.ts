/**
 * Configurable access catalog.
 *
 * Plan codes and entitlement keys are data. Prices, Stripe price IDs, and
 * seat counts are never hardcoded into authorization.
 */

export const ENTITLEMENT_KEYS = [
  "athlete_graph.basic",
  "athlete_graph.full",
  "integrations.connect",
  "integrations.history",
  "intelligence.basic",
  "intelligence.cross_source",
  "intelligence.advanced",
  "autopilot.basic",
  "autopilot.advanced",
  "recruiting.fitmap",
  "stakeholder.parent",
  "stakeholder.coach",
  "stakeholder.staff",
  "reports.export",
  "campus.dashboard",
  "campus.roster",
  "campus.intelligence",
] as const;

export type EntitlementKey = (typeof ENTITLEMENT_KEYS)[number];

export const PLAN_CODES = [
  "free",
  "individual",
  "advanced",
  "premium",
  "concierge",
  "campus",
  "beta_included",
  "proof_sprint_trial",
] as const;

export type PlanCode = (typeof PLAN_CODES)[number];

export type PlanDefinition = {
  code: PlanCode;
  name: string;
  entitlements: readonly EntitlementKey[];
};

/**
 * Default packaging. Operators may replace this via access_plans rows.
 * No prices live here — billing maps a provider plan id onto a code.
 */
export const DEFAULT_PLAN_CATALOG: readonly PlanDefinition[] = [
  {
    code: "free",
    name: "Free",
    entitlements: [
      "athlete_graph.basic",
      "intelligence.basic",
      "autopilot.basic",
    ],
  },
  {
    code: "individual",
    name: "Individual",
    entitlements: [
      "athlete_graph.basic",
      "athlete_graph.full",
      "integrations.connect",
      "intelligence.basic",
      "intelligence.cross_source",
      "autopilot.basic",
      "recruiting.fitmap",
      "stakeholder.parent",
    ],
  },
  {
    code: "advanced",
    name: "Advanced",
    entitlements: [
      "athlete_graph.basic",
      "athlete_graph.full",
      "integrations.connect",
      "integrations.history",
      "intelligence.basic",
      "intelligence.cross_source",
      "autopilot.basic",
      "autopilot.advanced",
      "recruiting.fitmap",
      "stakeholder.parent",
      "stakeholder.coach",
      "reports.export",
    ],
  },
  {
    code: "premium",
    name: "Premium",
    entitlements: [
      "athlete_graph.basic",
      "athlete_graph.full",
      "integrations.connect",
      "integrations.history",
      "intelligence.basic",
      "intelligence.cross_source",
      "intelligence.advanced",
      "autopilot.basic",
      "autopilot.advanced",
      "recruiting.fitmap",
      "stakeholder.parent",
      "stakeholder.coach",
      "reports.export",
    ],
  },
  {
    code: "concierge",
    name: "Concierge",
    entitlements: ENTITLEMENT_KEYS.filter((key) => !key.startsWith("campus.")),
  },
  {
    code: "campus",
    name: "Athlete Houze Campus Access",
    entitlements: [
      "athlete_graph.basic",
      "intelligence.basic",
      "intelligence.cross_source",
      "autopilot.basic",
      "recruiting.fitmap",
      "stakeholder.staff",
      "campus.dashboard",
      "campus.roster",
      "campus.intelligence",
      "reports.export",
    ],
  },
  {
    code: "proof_sprint_trial",
    name: "Proof Sprint · 60-day premium trial",
    entitlements: [
      "athlete_graph.basic",
      "athlete_graph.full",
      "integrations.connect",
      "integrations.history",
      "intelligence.basic",
      "intelligence.cross_source",
      "autopilot.basic",
      "recruiting.fitmap",
      "stakeholder.parent",
      "reports.export",
    ],
  },
  {
    code: "beta_included",
    name: "Football beta (grandfathered)",
    entitlements: [
      "athlete_graph.basic",
      "athlete_graph.full",
      "integrations.connect",
      "intelligence.basic",
      "intelligence.cross_source",
      "autopilot.basic",
      "recruiting.fitmap",
      "stakeholder.parent",
      "stakeholder.coach",
    ],
  },
];

export function entitlementsForPlan(
  planCode: string,
  catalog: readonly PlanDefinition[] = DEFAULT_PLAN_CATALOG,
): EntitlementKey[] {
  const plan = catalog.find((item) => item.code === planCode);
  return plan ? [...plan.entitlements] : [];
}

export function isEntitlementKey(value: string): value is EntitlementKey {
  return (ENTITLEMENT_KEYS as readonly string[]).includes(value);
}

import {
  DEFAULT_PLAN_CATALOG,
  entitlementsForPlan,
  isEntitlementKey,
  type EntitlementKey,
  type PlanCode,
  type PlanDefinition,
} from "./catalog";

export type GrantSubjectType = "user" | "athlete" | "organization";

export type AccessGrant = {
  subjectType: GrantSubjectType;
  subjectId: string;
  planCode: PlanCode | string;
  entitlementOverrides?: readonly string[];
  status: "active" | "paused" | "revoked" | "expired";
  startsAt?: string | null;
  endsAt?: string | null;
  source: "subscription" | "trial" | "admin_override" | "promotional" | "grandfathered" | "implicit";
};

export type ResolvedAccess = {
  entitlements: Set<EntitlementKey>;
  planCodes: string[];
  sources: AccessGrant["source"][];
};

export function grantIsEffective(grant: AccessGrant, now = new Date()): boolean {
  if (grant.status !== "active") return false;
  // Proof Sprint grants must be athlete-scoped, issued as trials, and have
  // an exact 60-day interval. Null/malformed dates or user-scoped grants
  // fail closed even if incorrectly inserted via an operator/DB path.
  if (grant.planCode === "proof_sprint_trial") {
    if (grant.subjectType !== "athlete" || grant.source !== "trial") return false;
    if (!grant.startsAt || !grant.endsAt) return false;
    const startMs = Date.parse(grant.startsAt);
    const endMs = Date.parse(grant.endsAt);
    if (
      !Number.isFinite(startMs) ||
      !Number.isFinite(endMs) ||
      endMs - startMs !== 60 * 24 * 60 * 60 * 1000
    ) return false;
  }
  // Invalid dates fail closed. An end timestamp is exclusive.
  if (grant.startsAt) {
    const start = Date.parse(grant.startsAt);
    if (!Number.isFinite(start) || start > now.getTime()) return false;
  }
  if (grant.endsAt) {
    const end = Date.parse(grant.endsAt);
    if (!Number.isFinite(end) || end <= now.getTime()) return false;
  }
  return true;
}

/**
 * Server-side entitlement union. Hiding a button is not authorization.
 *
 * `implicitBeta` preserves today's shipped Graph / Intelligence / Autopilot
 * for any authorized athlete relationship so existing customers are not locked
 * out while Campus and premium packaging come online.
 */
export function resolveEntitlements(opts: {
  grants: AccessGrant[];
  implicitBeta?: boolean;
  catalog?: readonly PlanDefinition[];
  now?: Date;
}): ResolvedAccess {
  const catalog = opts.catalog ?? DEFAULT_PLAN_CATALOG;
  const now = opts.now ?? new Date();
  const entitlements = new Set<EntitlementKey>();
  const planCodes: string[] = [];
  const sources: AccessGrant["source"][] = [];

  const grants = [...opts.grants];
  if (opts.implicitBeta) {
    grants.push({
      subjectType: "athlete",
      subjectId: "implicit",
      planCode: "beta_included",
      status: "active",
      source: "implicit",
    });
  }

  for (const grant of grants) {
    if (!grantIsEffective(grant, now)) continue;
    planCodes.push(grant.planCode);
    sources.push(grant.source);
    for (const key of entitlementsForPlan(grant.planCode, catalog)) {
      entitlements.add(key);
    }
    for (const raw of grant.entitlementOverrides ?? []) {
      if (isEntitlementKey(raw)) entitlements.add(raw);
    }
  }

  return { entitlements, planCodes, sources };
}

export function hasEntitlement(
  resolved: ResolvedAccess,
  key: EntitlementKey,
): boolean {
  return resolved.entitlements.has(key);
}

export class EntitlementDeniedError extends Error {
  readonly code = "ENTITLEMENT_DENIED";
  constructor(readonly entitlement: EntitlementKey) {
    super("Not found");
    this.name = "EntitlementDeniedError";
  }
}

export function requireEntitlement(
  resolved: ResolvedAccess,
  key: EntitlementKey,
): void {
  if (!hasEntitlement(resolved, key)) {
    throw new EntitlementDeniedError(key);
  }
}

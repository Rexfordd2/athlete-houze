import {
  hasEntitlement,
  resolveEntitlements,
  type AccessGrant,
} from "@/lib/access";

export type AthleteIntelligenceTier = "basic" | "premium";

/**
 * Only operator-accepted complimentary first-team cases are grandfathered for their already-shipped
 * Intelligence experience. Neither merely saving a free scan nor recording
 * a payment note creates an entitlement.
 */
export function isGrandfatheredIntelligenceCase(
  sprint: { paymentStatus: string; state: { accessPath: string; operatorAcceptedAt?: string | null } } | null,
): boolean {
  return (
    sprint?.paymentStatus === "comped" &&
    sprint.state.accessPath === "complimentary_team" &&
    Boolean(sprint.state.operatorAcceptedAt)
  );
}

export function intelligenceTierForGrants(input: {
  grants: AccessGrant[];
  complimentaryCase: { paymentStatus: string; state: { accessPath: string; operatorAcceptedAt?: string | null } } | null;
  now?: Date;
}): AthleteIntelligenceTier {
  const effective = resolveEntitlements({
    grants: input.grants,
    implicitBeta: isGrandfatheredIntelligenceCase(input.complimentaryCase),
    now: input.now,
  });
  return hasEntitlement(effective, "intelligence.cross_source") ? "premium" : "basic";
}

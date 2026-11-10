/**
 * Athlete Houze owns billing for Athlete Houze and Campus Access.
 *
 * The Proof Sprint is paid in person and recorded by an operator; there is no
 * online payment. This module maps subscription *state* onto entitlements. It
 * does not create checkout sessions, charge cards, or enable live billing.
 */

import {
  entitlementsForPlan,
  type EntitlementKey,
  type PlanCode,
} from "./catalog";

export const LIVE_BILLING_ENABLED =
  process.env.ENABLE_LIVE_BILLING === "true";

export const BILLING_PROVIDER = "stripe" as const;

export const SUBSCRIPTION_STATUSES = [
  "trialing",
  "active",
  "past_due",
  "canceled",
  "unpaid",
  "incomplete",
  "paused",
] as const;

export type BillingSubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export type BillingSubscriptionState = {
  provider: typeof BILLING_PROVIDER;
  providerSubscriptionId: string;
  status: BillingSubscriptionStatus;
  planCode: PlanCode | string;
  seatCount?: number | null;
  athleteCount?: number | null;
  currentPeriodEnd?: string | null;
  cancelAt?: string | null;
  gracePeriodEndsAt?: string | null;
  subjectType: "user" | "athlete" | "organization";
  subjectId: string;
};

/**
 * Payment/subscription → entitlements. Never performs a charge.
 * past_due keeps access through an explicit grace window; otherwise free.
 */
export function entitlementsFromSubscription(
  state: BillingSubscriptionState,
  now = new Date(),
): {
  planCode: string;
  entitlements: EntitlementKey[];
  access: "granted" | "grace" | "revoked";
  reason: string;
} {
  if (LIVE_BILLING_ENABLED === false && state.providerSubscriptionId.startsWith("live_")) {
    return {
      planCode: "free",
      entitlements: entitlementsForPlan("free"),
      access: "revoked",
      reason: "Live billing is not enabled. Live subscription ids are ignored.",
    };
  }

  const inGrace =
    state.status === "past_due" &&
    state.gracePeriodEndsAt != null &&
    Date.parse(state.gracePeriodEndsAt) >= now.getTime();

  if (state.status === "active" || state.status === "trialing" || inGrace) {
    return {
      planCode: state.planCode,
      entitlements: entitlementsForPlan(state.planCode),
      access: inGrace ? "grace" : "granted",
      reason: inGrace
        ? "Past due inside the configured grace period."
        : `Subscription ${state.status}.`,
    };
  }

  return {
    planCode: "free",
    entitlements: entitlementsForPlan("free"),
    access: "revoked",
    reason: `Subscription ${state.status} does not grant paid entitlements.`,
  };
}

export function assertNoLiveCharge(): void {
  if (LIVE_BILLING_ENABLED) {
    throw new Error("Live billing is flagged on — refuse to run sandbox charge helpers.");
  }
}

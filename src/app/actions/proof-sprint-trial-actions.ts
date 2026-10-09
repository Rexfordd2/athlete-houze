"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getOwnershipStore } from "@/lib/auth";
import { requireAuthenticatedOperator } from "@/lib/auth/athlete-authorization";
import { redactProductionError } from "@/lib/dev/mvp-guards";
import {
  activateProofSprintTrial,
  revokeProofSprintTrial,
  syncTrialExpiryForAthlete,
} from "@/lib/launch/trial-activation-store";

function revalidateTrialPaths() {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/proof-sprint");
  revalidatePath("/dashboard/intelligence");
  revalidatePath("/dashboard/proof-sprint-cases");
}

async function operatorTokens() {
  const h = await headers();
  return {
    headerToken:
      h.get("x-operator-token") ?? h.get("x-athlete-houze-operator-token"),
  };
}

/**
 * Operator-only. Activates the athlete-scoped 60-day trial only when
 * payment, consent, case acceptance, and both partner acknowledgments exist.
 * Does not charge cards or auto-renew.
 */
export async function activateProofSprintTrialAction(input: {
  athleteId: string;
  independentlyReviewedByOperator: boolean;
}) {
  try {
    const operator = await requireAuthenticatedOperator(
      getOwnershipStore(),
      await operatorTokens(),
    );
    const result = await activateProofSprintTrial({
      athleteId: input.athleteId,
      operatorUserId: operator.id,
      independentlyReviewedByOperator: input.independentlyReviewedByOperator,
    });
    if (result.ok) revalidateTrialPaths();
    return result;
  } catch (err) {
    return {
      ok: false as const,
      errorCode: "OPERATOR_AUTH",
      error: redactProductionError(err, "Could not activate trial."),
    };
  }
}

export async function revokeProofSprintTrialAction(input: {
  athleteId: string;
  reason:
    | "operator_revoke"
    | "refund"
    | "consent_withdrawn"
    | "partner_ack_revoked";
}) {
  try {
    await requireAuthenticatedOperator(
      getOwnershipStore(),
      await operatorTokens(),
    );
    const result = await revokeProofSprintTrial({
      athleteId: input.athleteId,
      reason: input.reason,
    });
    if (result.ok) revalidateTrialPaths();
    return result;
  } catch (err) {
    return {
      ok: false as const,
      errorCode: "OPERATOR_AUTH",
      error: redactProductionError(err, "Could not revoke trial."),
    };
  }
}

export async function syncProofSprintTrialExpiryAction(athleteId: string) {
  try {
    await requireAuthenticatedOperator(
      getOwnershipStore(),
      await operatorTokens(),
    );
    const result = await syncTrialExpiryForAthlete(athleteId);
    if (result?.ok) revalidateTrialPaths();
    return result ?? {
      ok: false as const,
      errorCode: "NOT_FOUND",
      error: "No active trial to sync.",
    };
  } catch (err) {
    return {
      ok: false as const,
      errorCode: "OPERATOR_AUTH",
      error: redactProductionError(err, "Could not sync trial expiry."),
    };
  }
}

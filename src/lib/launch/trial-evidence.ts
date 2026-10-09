import "server-only";

import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  proofSprintPartnerAcknowledgments,
} from "@/db/schema";
import { requireCommercialProofSprintEligibility } from "@/lib/launch-fulfillment/commercial-eligibility";
import { getProofSprintCaseForAthlete } from "@/lib/launch-fulfillment/store";
import { loadNilRosterConnectionView } from "@/lib/intelligence-spine/nil-roster-connect";
import { nilRosterIngestConfigured } from "@/lib/intelligence-spine/auth";
import type { DurableTrialEvidence } from "@/lib/launch/trial-lifecycle";

function vantaIngestConfigured(): boolean {
  return Boolean(
    process.env.APP_REPORT_TOKEN_VANTA?.trim() ||
      process.env.APP_REPORT_HMAC_SECRET_VANTA?.trim() ||
      process.env.APP_REPORT_TOKEN?.trim() ||
      process.env.APP_REPORT_HMAC_SECRET?.trim(),
  );
}

/**
 * Load authoritative, athlete-scoped evidence for trial activation.
 * Never trusts client booleans. Canary NIL connections do not count.
 */
export async function loadDurableTrialEvidence(input: {
  athleteId: string;
  now?: Date;
}): Promise<DurableTrialEvidence> {
  const now = input.now ?? new Date();
  const caseRow = await getProofSprintCaseForAthlete(input.athleteId);
  const packageId = caseRow?.packageId ?? "";
  const paymentStatus = (caseRow?.paymentStatus ??
    "not_collected") as DurableTrialEvidence["paymentStatus"];
  const settledOfflinePayment = paymentStatus === "paid_offline";
  const proofSprintCaseAccepted = Boolean(
    caseRow?.state.operatorAcceptedAt &&
      caseRow.state.accessPath === "commercial_reservation" &&
      settledOfflinePayment,
  );

  let currentAthleteConsent = false;
  try {
    await requireCommercialProofSprintEligibility(input.athleteId);
    currentAthleteConsent = true;
  } catch {
    currentAthleteConsent = false;
  }

  const db = getDb();
  const nilConnection = await loadNilRosterConnectionView(db, input.athleteId, {
    ingestConfigured: nilRosterIngestConfigured(),
    now,
  });
  const verifiedNilRosterAccountAccess =
    nilConnection.status === "connected" &&
    nilConnection.enrollmentKind === "production" &&
    nilConnection.productionReportCount > 0;

  const [nilAck] = packageId
    ? await db
        .select()
        .from(proofSprintPartnerAcknowledgments)
        .where(
          and(
            eq(proofSprintPartnerAcknowledgments.athleteId, input.athleteId),
            eq(proofSprintPartnerAcknowledgments.packageId, packageId),
            eq(proofSprintPartnerAcknowledgments.partner, "nil_roster"),
            isNull(proofSprintPartnerAcknowledgments.revokedAt),
          ),
        )
        .limit(1)
    : [undefined];

  const [vantaAck] = packageId
    ? await db
        .select()
        .from(proofSprintPartnerAcknowledgments)
        .where(
          and(
            eq(proofSprintPartnerAcknowledgments.athleteId, input.athleteId),
            eq(proofSprintPartnerAcknowledgments.packageId, packageId),
            eq(proofSprintPartnerAcknowledgments.partner, "vanta"),
            isNull(proofSprintPartnerAcknowledgments.revokedAt),
          ),
        )
        .limit(1)
    : [undefined];

  const vantaAckLive =
    !!vantaAck &&
    (!vantaAck.expiresAt || vantaAck.expiresAt.getTime() > now.getTime());
  const nilAckLive =
    !!nilAck &&
    (!nilAck.expiresAt || nilAck.expiresAt.getTime() > now.getTime());

  const verifiedVantaAccountAccess = vantaAckLive;

  return {
    packageId,
    athleteId: input.athleteId,
    settledOfflinePayment,
    paymentStatus,
    currentAthleteConsent,
    proofSprintCaseAccepted,
    verifiedVantaAccountAccess,
    verifiedNilRosterAccountAccess: verifiedNilRosterAccountAccess && nilAckLive,
    independentlyReviewedByOperator: false,
    vantaAcknowledgmentId: vantaAckLive ? vantaAck.id : null,
    nilRosterAcknowledgmentId: nilAckLive ? nilAck.id : null,
    vantaExternalAccountId: vantaAckLive ? vantaAck.externalAccountId : null,
    nilRosterExternalAccountId: nilAckLive
      ? nilAck.externalAccountId
      : nilConnection.externalAthleteId,
    partnersReachable: vantaIngestConfigured() && nilRosterIngestConfigured(),
  };
}

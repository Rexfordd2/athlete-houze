import "server-only";

import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { athletes, athleteUserRelationships, consentRecords, users } from "@/db/schema";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { readLegalDocumentsStatus } from "@/lib/privacy/legal-documents";

/**
 * Fail-closed eligibility for an in-person commercial Proof Sprint.
 * Not a general athlete-read API; callers must authenticate an operator
 * before invoking. This does not authorize cross-application data sharing.
 */
export async function requireCommercialProofSprintEligibility(
  athleteId: string,
): Promise<{ athleteId: string; accountUserId: string }> {
  if (!/^[0-9a-fA-F]{8}-[0-9a-fA-F-]{27,36}$/.test(athleteId) ||
      athleteId === DEMO_ATHLETE_ID) {
    throw new Error("This athlete is not eligible for commercial enrollment.");
  }
  const legal = readLegalDocumentsStatus();
  if (!legal.ready) {
    throw new Error("Current legal documents must be configured before enrollment.");
  }

  const db = getDb();
  const [athlete] = await db.select({
    id: athletes.id,
    userId: athletes.userId,
    classification: athletes.classification,
  }).from(athletes).where(eq(athletes.id, athleteId)).limit(1);
  if (!athlete) throw new Error("This athlete is not eligible for commercial enrollment.");

  const [account] = await db.select({ status: users.accountStatus })
    .from(users).where(eq(users.id, athlete.userId)).limit(1);
  if (!account || account.status !== "active") {
    throw new Error("An active athlete account is required.");
  }

  const owners = await db.select({
    userId: athleteUserRelationships.userId,
    relationshipType: athleteUserRelationships.relationshipType,
  }).from(athleteUserRelationships).where(and(
    eq(athleteUserRelationships.athleteId, athleteId),
    eq(athleteUserRelationships.status, "active"),
    inArray(athleteUserRelationships.relationshipType, ["athlete_self", "guardian"]),
  ));
  if (owners.length === 0) throw new Error("An active athlete or guardian relationship is required.");

  const guardianIds = owners.filter(o => o.relationshipType === "guardian").map(o => o.userId);
  if (athlete.classification === "high_school" && guardianIds.length === 0) {
    throw new Error("Verified guardian involvement is required for youth enrollment.");
  }

  // Explicitly require BOTH current document acknowledgments for a
  // relationship holder; do not infer consent from merely opening a page.
  const acknowledged = await db.select({
    userId: consentRecords.userId,
    documentType: consentRecords.documentType,
    policyVersion: consentRecords.policyVersion,
    termsVersion: consentRecords.termsVersion,
    youthPath: consentRecords.youthPath,
    guardianAcknowledged: consentRecords.guardianAcknowledged,
  }).from(consentRecords).where(and(
    eq(consentRecords.athleteId, athleteId),
    inArray(consentRecords.userId, owners.map(o => o.userId)),
  ));

  function hasCurrentAcknowledgments(userId: string, guardianRequired: boolean): boolean {
    const own = acknowledged.filter(row =>
      row.userId === userId &&
      (!guardianRequired || (row.youthPath && row.guardianAcknowledged)),
    );
    return own.some(r =>
      r.documentType === "privacy" &&
      r.policyVersion === legal.privacyVersion &&
      r.termsVersion === legal.termsVersion,
    ) && own.some(r =>
      r.documentType === "terms" &&
      r.policyVersion === legal.termsVersion &&
      r.termsVersion === legal.termsVersion,
    );
  }

  const current = athlete.classification === "high_school"
    ? guardianIds.some(id => hasCurrentAcknowledgments(id, true))
    : owners.some(o => hasCurrentAcknowledgments(o.userId, false));

  if (!current) throw new Error("Current adult or guardian consent is required before an in-person sale.");
  return { athleteId, accountUserId: athlete.userId };
}

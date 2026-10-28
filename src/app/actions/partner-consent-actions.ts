"use server";

import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { athleteExternalIdentities, reviewEvents } from "@/db/schema";
import { canWriteAthleteResource } from "@/lib/auth/athlete-authorization";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { disconnectExternalIdentity } from "@/lib/intelligence-spine/identity";
import {
  buildConsentGrant,
  readConsentGrant,
  revokeConsentGrant,
} from "@/lib/integrations/partner-access";

async function consentActor() {
  const access = await requirePageAthleteAccess({ resource: "journey" });
  if (!canWriteAthleteResource(access.relationship, "consent")) {
    redirect("/dashboard/connected-apps?consent=authority");
  }
  return access;
}

export async function grantPartnerConnection(formData: FormData): Promise<void> {
  const access = await consentActor();
  const backfillRaw = formData.get("historicalBackfill");
  const built = buildConsentGrant({
    grantId: randomUUID(),
    sourceApp: String(formData.get("sourceApp") ?? ""),
    selectedAthleteId: access.athleteId,
    requestedAthleteId: String(formData.get("athleteId") ?? ""),
    evidenceCategories: formData.getAll("evidence").map(String),
    purpose: String(formData.get("purpose") ?? ""),
    expiresAt: String(formData.get("expiresAt") ?? ""),
    historicalBackfill: backfillRaw === "yes" ? true : backfillRaw === "no" ? false : null,
    now: new Date(),
  });
  if (!built.ok) redirect(`/dashboard/connected-apps?consent=${built.reason}`);

  await db.insert(reviewEvents).values({
    entityType: "partner_consent",
    entityId: built.grant.grantId,
    athleteId: access.athleteId,
    eventType: "partner_granted",
    reason: built.grant.purpose,
    reviewerLabel: access.relationship.relationshipType,
    metadata: { consentGrant: built.grant },
  });
  const rows = await db
    .select()
    .from(athleteExternalIdentities)
    .where(
      and(
        eq(athleteExternalIdentities.athleteId, access.athleteId),
        eq(athleteExternalIdentities.sourceApp, built.grant.sourceApp),
      ),
    );
  for (const row of rows) {
    await db
      .update(athleteExternalIdentities)
      .set({
        metadata: { ...(row.metadata ?? {}), consentGrant: built.grant },
        consentedAt: new Date(built.grant.consentedAt),
        backfillConsentedAt: built.grant.historicalBackfill ? new Date(built.grant.consentedAt) : row.backfillConsentedAt,
        updatedAt: new Date(),
      })
      .where(eq(athleteExternalIdentities.id, row.id));
  }
  revalidatePath("/dashboard/connected-apps");
  redirect("/dashboard/connected-apps?consent=saved");
}

export async function revokePartnerConnection(formData: FormData): Promise<void> {
  const access = await consentActor();
  const sourceApp = String(formData.get("sourceApp") ?? "");
  const rows = await db
    .select()
    .from(athleteExternalIdentities)
    .where(
      and(
        eq(athleteExternalIdentities.athleteId, access.athleteId),
        eq(athleteExternalIdentities.sourceApp, sourceApp),
      ),
    );
  const now = new Date();
  let revoked = false;
  const revokeOne = async (current: NonNullable<ReturnType<typeof readConsentGrant>>) => {
    if (current.status === "revoked" || current.sourceApp !== sourceApp) return;
    const grant = revokeConsentGrant(current, now);
    await db.insert(reviewEvents).values({
      entityType: "partner_consent",
      entityId: grant.grantId,
      athleteId: access.athleteId,
      eventType: "partner_revoked",
      reason: "Athlete or guardian revoked partner access",
      reviewerLabel: access.relationship.relationshipType,
      metadata: { consentGrant: grant },
    });
    revoked = true;
  };
  for (const row of rows) {
    const current = readConsentGrant(row.metadata);
    if (!current) continue;
    await db
      .update(athleteExternalIdentities)
      .set({
        metadata: { ...(row.metadata ?? {}), consentGrant: revokeConsentGrant(current, now) },
        updatedAt: now,
      })
      .where(eq(athleteExternalIdentities.id, row.id));
    await revokeOne(current);
  }
  if (!revoked) {
    const audits = await db
      .select({ metadata: reviewEvents.metadata })
      .from(reviewEvents)
      .where(
        and(
          eq(reviewEvents.athleteId, access.athleteId),
          eq(reviewEvents.entityType, "partner_consent"),
        ),
      )
      .limit(12);
    for (const audit of audits) {
      const current = readConsentGrant(audit.metadata);
      if (current?.sourceApp === sourceApp && current.status === "active") {
        await revokeOne(current);
        break;
      }
    }
  }
  if (revoked) {
    await disconnectExternalIdentity(db, { athleteId: access.athleteId, sourceApp });
  }
  revalidatePath("/dashboard/connected-apps");
  redirect(`/dashboard/connected-apps?consent=${revoked ? "revoked" : "nothing"}`);
}

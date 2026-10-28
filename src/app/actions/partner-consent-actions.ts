"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { canWriteAthleteResource } from "@/lib/auth/athlete-authorization";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { disconnectExternalIdentity } from "@/lib/intelligence-spine/identity";
import { createNilRosterConnectIntent } from "@/lib/intelligence-spine/nil-roster-connect";
import { createVantaConnectIntent } from "@/lib/intelligence-spine/vanta-connect";
import {
  PARTNER_PAIRING_COOKIE,
  approvedPartner,
  buildConsentGrant,
} from "@/lib/integrations/partner-access";
import {
  revokePartnerGrant,
  savePartnerGrant,
} from "@/lib/integrations/partner-consent-store";

async function consentActor() {
  const access = await requirePageAthleteAccess({ resource: "journey" });
  if (!canWriteAthleteResource(access.relationship, "consent")) {
    redirect("/dashboard/connected-apps?consent=authority");
  }
  return access;
}

async function rememberPairingCode(code: string, sourceApp: string, expiresAt: string) {
  const jar = await cookies();
  jar.set(PARTNER_PAIRING_COOKIE, JSON.stringify({ code, sourceApp, expiresAt }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/dashboard/connected-apps",
    maxAge: 15 * 60,
  });
}

async function issuePairingCode(sourceApp: string, athleteId: string, createdByUserId: string) {
  if (!approvedPartner(sourceApp)) return null;
  if (sourceApp === "vanta") {
    return createVantaConnectIntent(db, { athleteId, createdByUserId });
  }
  if (sourceApp === "nil_roster") {
    return createNilRosterConnectIntent(db, { athleteId, createdByUserId });
  }
  return null;
}

export async function grantPartnerConnection(formData: FormData): Promise<void> {
  const access = await consentActor();
  if (String(formData.get("confirmConsent") ?? "") !== "yes") {
    redirect("/dashboard/connected-apps?consent=confirm_required");
  }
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

  const saved = await savePartnerGrant(db, {
    grant: built.grant,
    createdByUserId: access.user.id,
  });
  if (!saved.ok) redirect("/dashboard/connected-apps?consent=unavailable");

  let pairing: { code: string; expiresAt: string } | null = null;
  try {
    pairing = await issuePairingCode(built.grant.sourceApp, access.athleteId, access.user.id);
    if (pairing) await rememberPairingCode(pairing.code, built.grant.sourceApp, pairing.expiresAt);
  } catch {
    revalidatePath("/dashboard/connected-apps");
    redirect("/dashboard/connected-apps?consent=saved_pairing_failed");
  }
  revalidatePath("/dashboard/connected-apps");
  redirect(
    pairing
      ? "/dashboard/connected-apps?consent=saved"
      : "/dashboard/connected-apps?consent=saved_without_pairing",
  );
}

export async function revokePartnerConnection(formData: FormData): Promise<void> {
  const access = await consentActor();
  const sourceApp = String(formData.get("sourceApp") ?? "");
  if (!approvedPartner(sourceApp)) redirect("/dashboard/connected-apps?consent=provider_not_approved");
  const revoked = await revokePartnerGrant(db, {
    athleteId: access.athleteId,
    sourceApp,
    now: new Date(),
  });
  if (!revoked.ok && revoked.reason === "unavailable") {
    redirect("/dashboard/connected-apps?consent=unavailable");
  }
  if (!revoked.ok && revoked.reason === "conflict") {
    redirect("/dashboard/connected-apps?consent=conflict");
  }
  if (revoked.ok) {
    try {
      await disconnectExternalIdentity(db, { athleteId: access.athleteId, sourceApp });
    } catch {
      revalidatePath("/dashboard/connected-apps");
      redirect("/dashboard/connected-apps?consent=revoked");
    }
  }
  revalidatePath("/dashboard/connected-apps");
  redirect(`/dashboard/connected-apps?consent=${revoked.ok ? "revoked" : "nothing"}`);
}

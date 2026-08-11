import Link from "next/link";
import { Suspense } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { ParticipantSetupPanel } from "@/components/auth/ParticipantSetupPanel";
import { requireCurrentInternalUser, getOwnershipStore } from "@/lib/auth";
import { AuthenticationRequiredError } from "@/lib/auth/identity";
import { AccountDisabledError } from "@/lib/auth/internal-user";
import { readLegalDocumentsStatus } from "@/lib/privacy/legal-documents";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/**
 * Participant onboarding when a signed-in user has no owned athlete yet.
 * Never falls back to DEMO_ATHLETE_ID. Auth-check remains diagnostic-only.
 */
export default async function DashboardSetupPage() {
  const store = getOwnershipStore();
  try {
    await requireCurrentInternalUser(store);
  } catch (err) {
    if (
      err instanceof AuthenticationRequiredError ||
      err instanceof AccountDisabledError
    ) {
      redirect("/sign-in?redirect=%2Fdashboard%2Fsetup");
    }
    throw err;
  }

  const user = await requireCurrentInternalUser(store);
  const relationships = await store.listActiveRelationshipsForUser(user.id);
  const hasOwnedAthlete = relationships.some(
    (r) => r.relationshipType === "athlete_self",
  );
  if (hasOwnedAthlete) {
    redirect("/dashboard");
  }

  const legal = readLegalDocumentsStatus();

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <GlassPanel className="space-y-4 p-6">
        <Suspense
          fallback={
            <div className="space-y-3">
              <h1 className="font-display text-2xl text-white">
                Welcome to Athlete Houze
              </h1>
              <p className="text-sm text-muted">Loading setup…</p>
              <Link
                href="/football"
                className="inline-flex min-h-11 items-center text-sm text-electric hover:underline"
              >
                Build football recruiting board
              </Link>
            </div>
          }
        >
          <ParticipantSetupPanel
            privacyVersion={legal.privacyVersion}
            termsVersion={legal.termsVersion}
            legalReady={legal.ready}
            hasOwnedAthlete={false}
          />
        </Suspense>
      </GlassPanel>
    </div>
  );
}

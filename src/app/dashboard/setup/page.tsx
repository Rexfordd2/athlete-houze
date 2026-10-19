import Link from "next/link";
import { Suspense } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { CanonicalSetupForm } from "@/components/auth/CanonicalSetupForm";
import {
  AthleteGatewayError,
  resolveActiveAthleteContext,
} from "@/lib/auth/active-athlete-context";
import {
  DEFAULT_CANONICAL_PREFILL,
  type CanonicalSetupPrefill,
} from "@/lib/auth/canonical-setup-schema";
import { sanitizeReturnPath } from "@/lib/auth/safe-redirect";
import {
  isPrivateOnboardingLegalAllowed,
  readLegalDocumentsStatus,
  toPublicLegalDocumentsView,
} from "@/lib/privacy/legal-documents";
import { LEGAL_CONFIGURATION_ERROR_CODE } from "@/lib/privacy/legal-configuration-error";
import { listAthleteAdditionalSports } from "@/lib/athlete-houze/additional-sports";
import { resolveSetupGateway } from "@/lib/auth/setup-gateway";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/**
 * Canonical Setup: create, edit (prefilled), or short consent-update.
 * Uses the same active-athlete gateway as Autopilot, Graph, and Intelligence.
 */
export default async function DashboardSetupPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string; redirect?: string; add?: string }>;
}) {
  const params = await searchParams;
  const { context, supportMember } = await resolveSetupGateway(resolveActiveAthleteContext);
  const addingAthlete =
    params.add === "athlete" &&
    context.status === "READY" &&
    context.role === "guardian";

  if (context.status === "SIGNED_OUT") {
    redirect("/sign-in?redirect=%2Fdashboard%2Fsetup");
  }
  if (context.status === "SERVER_ERROR") {
    throw new AthleteGatewayError(context.reasonCode, context.correlationId);
  }
  if (
    context.status === "FORBIDDEN" ||
    (supportMember &&
      context.status !== "CONSENT_UPDATE_REQUIRED" &&
      context.status !== "READY")
  ) {
    redirect("/dashboard/access-denied");
  }

  const requestedContinue = sanitizeReturnPath(params.redirect) ?? "/dashboard";
  const continuePath =
    requestedContinue === "/dashboard/setup" ||
    requestedContinue.startsWith("/dashboard/setup?")
      ? "/dashboard"
      : requestedContinue;

  if (context.status === "READY" && !addingAthlete) {
    redirect(continuePath);
  }

  const legal = readLegalDocumentsStatus();
  const publicLegal = toPublicLegalDocumentsView(legal);
  const legalConfigurationError =
    !isPrivateOnboardingLegalAllowed() ||
    params.reason === LEGAL_CONFIGURATION_ERROR_CODE;

  const mode = addingAthlete
    ? "add_athlete"
    : context.status === "CONSENT_UPDATE_REQUIRED"
      ? "consent_update"
      : context.status === "NO_ATHLETE_LINK"
        ? "create"
        : "edit";

  // A support member's notice form must not carry the athlete's profile.
  const athletePrefill: CanonicalSetupPrefill = supportMember
    ? { ...DEFAULT_CANONICAL_PREFILL, displayName: "" }
    : addingAthlete
      ? {
          ...DEFAULT_CANONICAL_PREFILL,
          relationshipIntent: "parent_or_guardian",
          displayName: "",
        }
      : (context.prefill ?? {
          ...DEFAULT_CANONICAL_PREFILL,
          displayName: context.user?.fullName?.trim() || "",
        });
  if (context.activeAthleteId && !addingAthlete && !supportMember) {
    athletePrefill.additionalSports = await listAthleteAdditionalSports(
      context.activeAthleteId,
    );
  }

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
                href="/recruiting-board"
                className="inline-flex min-h-11 items-center text-sm text-electric hover:underline"
              >
                Continue to recruiting
              </Link>
              <Link
                href="/football"
                className="inline-flex min-h-11 items-center text-sm text-white/70 hover:underline"
              >
                Football-specific board
              </Link>
            </div>
          }
        >
          <CanonicalSetupForm
            mode={mode}
            prefill={athletePrefill}
            continuePath={continuePath}
            privacyVersion={publicLegal.privacyVersion}
            termsVersion={publicLegal.termsVersion}
            legalReady={legal.ready}
            privateOnboardingAllowed={publicLegal.privateOnboardingAllowed}
            legalConfigurationError={legalConfigurationError}
            accountName={context.user?.fullName?.trim() || ""}
            canAddAthlete={context.role === "guardian" && context.status !== "NO_ATHLETE_LINK"}
          />
        </Suspense>
      </GlassPanel>
    </div>
  );
}

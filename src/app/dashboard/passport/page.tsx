import Link from "next/link";
import { db } from "@/db/client";
import { PassportBuilderPanel } from "@/components/passport/PassportBuilderPanel";
import { PassportPreview } from "@/components/passport/PassportPreview";
import { PassportReadinessScore } from "@/components/passport/PassportReadinessScore";
import { MomentumProofCards } from "@/components/passport/MomentumProofCards";
import { AssessmentReportPanel } from "@/components/passport/AssessmentReportPanel";
import { PassportShareLinksPanel } from "@/components/passport/PassportShareLinksPanel";
import { PassportReviewControls } from "@/components/passport/PassportReviewControls";
import { getAthletePassport } from "@/lib/passport";
import { getDeploymentReadiness } from "@/lib/deployment";
import { DEMO_ATHLETE_ID } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function PassportDashboardPage() {
  const deployment = getDeploymentReadiness();
  const bundle = await getAthletePassport(db, DEMO_ATHLETE_ID);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
            Athlete Passport
          </p>
          <h2 className="mt-1 font-display text-3xl text-white">
            Momentum Proof Layer
          </h2>
          <p className="mt-1 text-sm text-muted">
            Verified athlete profile + proof of development — read-only render, explicit actions only.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="font-hud text-sm uppercase tracking-wider text-muted hover:text-white"
        >
          ← Back to Momentum
        </Link>
      </div>

      <section className="grid gap-4 lg:grid-cols-3">
        <PassportReadinessScore
          readiness={bundle.readiness}
          readinessScore={bundle.passport?.readinessScore ?? 0}
        />
        <PassportReviewControls passport={bundle.passport} />
        <PassportShareLinksPanel shareLinks={bundle.shareLinks} />
      </section>

      <PassportBuilderPanel
        athleteId={DEMO_ATHLETE_ID}
        passportId={bundle.passport?.id ?? null}
        status={bundle.passport?.status ?? null}
        mutationsEnabled={deployment.demoMutationsEnabled}
      />

      <section className="grid gap-4 lg:grid-cols-2">
        <PassportPreview passport={bundle.passport} />
        <MomentumProofCards proofCards={bundle.proofCards} />
      </section>

      <AssessmentReportPanel report={bundle.assessmentReport} />
    </div>
  );
}

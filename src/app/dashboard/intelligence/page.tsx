import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { resolveAthleteIntelligenceTier } from "@/lib/access/intelligence-tier-server";
import { db, withDbTimeout } from "@/db/client";
import { databaseOperationDeadlineMs } from "@/db/loopback-connect-timeout";
import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";
import { RetrySurfaceButton } from "@/components/athlete-houze/RetrySurfaceButton";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { isMissingSchemaError, SchemaNotReadyError } from "@/lib/db/schema-readiness";
import { redirect } from "next/navigation";
import {
  assembleAthleteIntelligence,
  diagnosticsAllowedForScope,
  projectIntelligenceForRole,
  stakeholderRoleForRelationship,
  type ProjectedIntelligenceBundle,
  type StakeholderRole,
} from "@/lib/intelligence-spine";
import { IntelligenceDashboard } from "@/components/dashboard/IntelligenceDashboard";
import {
  INTELLIGENCE_TABS,
  resolveIntelligenceTab,
} from "@/lib/intelligence-spine/intelligence-tabs";
import { loadNextStep } from "@/lib/next-step/load-next-step";
import {
  canReviewAutopilotForAthlete,
  canWriteAutopilotForAthlete,
} from "@/app/actions/autopilot-actions";

export const dynamic = "force-dynamic";

type AssembleOutcome =
  | { ok: true; bundle: ProjectedIntelligenceBundle }
  | { ok: false; kind: "schema_not_ready" | "recoverable" };

async function safeAssemble(
  athleteId: string,
  viewerRole: StakeholderRole,
  includeDiagnostics: boolean,
): Promise<AssembleOutcome> {
  try {
    const bundle = await withDbTimeout(
      assembleAthleteIntelligence(db, {
        athleteId,
        viewerRole,
        persist: false,
      }),
      databaseOperationDeadlineMs(process.env.DATABASE_URL, 8_000),
      "intelligence assemble",
    );
    return {
      ok: true,
      bundle: projectIntelligenceForRole({ bundle, viewerRole, includeDiagnostics }),
    };
  } catch (error) {
    if (error instanceof SchemaNotReadyError || isMissingSchemaError(error)) {
      return { ok: false, kind: "schema_not_ready" };
    }
    return { ok: false, kind: "recoverable" };
  }
}

function FailureState({
  kind,
  title,
  body,
}: {
  kind: "empty" | "server-error";
  title: string;
  body: string;
}) {
  return (
    <AthleteSurfaceState kind={kind} title={title} body={body}>
      {kind === "server-error" ? <RetrySurfaceButton /> : null}
      <Link
        href="/dashboard"
        className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
      >
        Back to Home
      </Link>
      <Link
        href="/dashboard/athlete-graph"
        className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
      >
        Open Athlete Graph
      </Link>
    </AthleteSurfaceState>
  );
}

export default async function IntelligencePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const access = await requirePageAthleteAccess({ resource: "journey" });
  if (access.athleteId === DEMO_ATHLETE_ID) {
    redirect("/dashboard/access-denied");
  }

  /*
   * The projection follows the caller's stored relationship. There is no role
   * selector, so a linked coach cannot open the athlete's private view by
   * editing the URL.
   */
  let tier: "basic" | "premium";
  try {
    tier = await resolveAthleteIntelligenceTier({
      userId: access.user.id,
      athleteId: access.athleteId,
    });
  } catch {
    return (
      <FailureState
        kind="server-error"
        title="Intelligence access is temporarily unavailable"
        body="We could not verify your access level. Your saved work is unchanged. Retry shortly."
      />
    );
  }

  // Keep the genuinely free experience useful while withholding cross-app
  // Intelligence assembly, source data and proprietary insights on the server.
  if (tier === "basic") {
    return (
      <div className="space-y-6">
        <GlassPanel className="space-y-4 p-6">
          <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
            Athlete Intelligence · Free Basic · premium trial not active
          </p>
          <h1 className="font-display text-3xl text-white">Your next step starts with your existing work</h1>
          <p className="text-sm text-muted">
            Your Athlete Houze account, Athlete Graph, saved recruiting work and the public
            GameSpeed experience remain available without a purchase. Build your record and
            review the proof you already have. Cross-source analysis and supported premium
            companion access are part of a separate, in-person guided Proof Sprint trial,
            which is not yet available for automatic activation. Additional consulting is
            $65/hour and arranged separately — it is not included with Free Basic or the
            Proof Sprint package.
          </p>
          <div className="flex flex-wrap gap-4">
            <Link href="/dashboard/athlete-graph" className="font-hud text-xs uppercase tracking-wider text-gold">
              Review your Athlete Graph
            </Link>
            <Link href="/dashboard/recruiting-board" className="font-hud text-xs uppercase tracking-wider text-gold">
              Review recruiting steps
            </Link>
            <Link href="/proof-sprint" className="font-hud text-xs uppercase tracking-wider text-gold">
              Learn about the $150 in-person Proof Sprint
            </Link>
          </div>
        </GlassPanel>
      </div>
    );
  }

  const viewerRole = stakeholderRoleForRelationship(
    access.relationship.relationshipType,
  );
  const includeDiagnostics = diagnosticsAllowedForScope(access.effectiveScope.read);

  const params = await searchParams;
  const tab = resolveIntelligenceTab(params.tab);

  const outcome = await safeAssemble(
    access.athleteId,
    viewerRole,
    includeDiagnostics,
  );

  const [nextStep, canWrite, canReview] = await Promise.all([
    withDbTimeout(
      loadNextStep({
        athleteId: access.athleteId,
        userId: access.user.id,
        viewerRole,
      }),
      databaseOperationDeadlineMs(process.env.DATABASE_URL, 8_000),
      "intelligence next step",
    ).catch(() => null),
    canWriteAutopilotForAthlete(access.athleteId),
    canReviewAutopilotForAthlete(access.athleteId),
  ]);

  if (!outcome.ok) {
    if (outcome.kind === "schema_not_ready") {
      return (
        <FailureState
          kind="empty"
          title="Intelligence is not ready yet"
          body="This module has nothing to show yet. Athlete Graph and your saved work are unchanged. No private evidence was fabricated."
        />
      );
    }
    return (
        <FailureState
          kind="server-error"
          title="Intelligence could not load"
          body="This is a temporary problem, not a missing profile. Your Athlete Graph and profile are unchanged — retry shortly."
        />
    );
  }

  return (
    <IntelligenceDashboard
      bundle={outcome.bundle}
      tabs={INTELLIGENCE_TABS}
      activeTab={tab}
      nextStep={nextStep?.model ?? null}
      nextStepAction={nextStep?.stepAction ?? null}
      canWrite={canWrite}
      canReview={canReview}
    />
  );
}

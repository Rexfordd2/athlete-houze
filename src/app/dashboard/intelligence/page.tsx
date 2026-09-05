import Link from "next/link";
import { db, withDbTimeout } from "@/db/client";
import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";
import { RetrySurfaceButton } from "@/components/athlete-houze/RetrySurfaceButton";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { isMissingSchemaError, SchemaNotReadyError } from "@/lib/db/schema-readiness";
import { redirect } from "next/navigation";
import {
  assembleAthleteIntelligence,
  type StakeholderRole,
  STAKEHOLDER_ROLES,
} from "@/lib/intelligence-spine";
import { IntelligenceDashboard } from "@/components/dashboard/IntelligenceDashboard";
import { RECRUITING_FITMAP_PATH } from "@/lib/athlete-houze/athlete-nav";

export const dynamic = "force-dynamic";

type AssembleOutcome =
  | { ok: true; bundle: Awaited<ReturnType<typeof assembleAthleteIntelligence>> }
  | { ok: false; kind: "schema_not_ready" | "recoverable" };

async function safeAssemble(
  athleteId: string,
  role: StakeholderRole,
): Promise<AssembleOutcome> {
  try {
    const bundle = await withDbTimeout(
      assembleAthleteIntelligence(db, {
        athleteId,
        viewerRole: role,
        persist: false,
      }),
      8_000,
      "intelligence assemble",
    );
    return { ok: true, bundle };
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
        href={RECRUITING_FITMAP_PATH}
        className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
      >
        Open Recruiting FitMap
      </Link>
    </AthleteSurfaceState>
  );
}

export default async function IntelligencePage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const access = await requirePageAthleteAccess({ resource: "journey" });
  if (access.athleteId === DEMO_ATHLETE_ID) {
    redirect("/dashboard/access-denied");
  }

  const params = await searchParams;
  const roleRaw = params.role ?? "athlete";
  const role = (STAKEHOLDER_ROLES as readonly string[]).includes(roleRaw)
    ? (roleRaw as StakeholderRole)
    : "athlete";

  const outcome = await safeAssemble(access.athleteId, role);

  if (!outcome.ok) {
    if (outcome.kind === "schema_not_ready") {
      return (
        <FailureState
          kind="empty"
          title="Intelligence is not ready yet"
          body="This module has nothing to show yet. Recruiting FitMap and your saved work are unchanged. No private evidence was fabricated."
        />
      );
    }
    return (
        <FailureState
          kind="server-error"
          title="Intelligence could not load"
          body="This is a temporary problem, not a missing profile. Your Recruiting FitMap and profile are unchanged — retry shortly."
        />
    );
  }

  return <IntelligenceDashboard bundle={outcome.bundle} activeRole={role} />;
}

import Link from "next/link";
import { db, withDbTimeout } from "@/db/client";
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
  title,
  body,
}: {
  title: string;
  body: string;
}) {
  return (
    <div className="space-y-4 overflow-x-hidden" role="alert">
      <h1 className="font-display text-2xl text-white">Intelligence</h1>
      <div className="glass-hud rounded-sm border border-white/10 p-4 sm:p-6">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          {title}
        </p>
        <p className="mt-2 text-sm text-muted">{body}</p>
        <p className="mt-4 text-sm text-muted">
          <Link href="/dashboard" className="text-gold underline">
            Back to overview
          </Link>
          {" · "}
          <Link
            href="/dashboard/recruiting-board"
            className="text-gold underline"
          >
            Recruiting Board
          </Link>
        </p>
      </div>
    </div>
  );
}

export default async function IntelligencePage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const access = await requirePageAthleteAccess({ resource: "journey" });
  if (access.athleteId === DEMO_ATHLETE_ID) {
    redirect("/dashboard/setup");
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
          title="Unavailable"
          body="Intelligence storage is not fully configured on this environment yet. Recruiting Board and session tools are unchanged. No private evidence was fabricated."
        />
      );
    }
    return (
      <FailureState
        title="Temporary problem"
        body="Intelligence could not load right now. Your Recruiting Board and profile are unchanged — retry shortly."
      />
    );
  }

  return <IntelligenceDashboard bundle={outcome.bundle} activeRole={role} />;
}

import Link from "next/link";
import { db, withDbTimeout } from "@/db/client";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { redirect } from "next/navigation";
import {
  assembleAthleteIntelligence,
  type StakeholderRole,
  STAKEHOLDER_ROLES,
} from "@/lib/intelligence-spine";
import { IntelligenceDashboard } from "@/components/dashboard/IntelligenceDashboard";

export const dynamic = "force-dynamic";

async function safeAssemble(athleteId: string, role: StakeholderRole) {
  try {
    return await withDbTimeout(
      assembleAthleteIntelligence(db, {
        athleteId,
        viewerRole: role,
        persist: false,
      }),
      8_000,
      "intelligence assemble",
    );
  } catch {
    return null;
  }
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

  const bundle = await safeAssemble(access.athleteId, role);

  if (!bundle) {
    return (
      <div className="space-y-4 overflow-x-hidden" role="alert">
        <h1 className="font-display text-2xl text-white">Intelligence</h1>
        <p className="text-sm text-muted">
          Intelligence could not load right now. Your Recruiting Board and
          profile are unchanged.{" "}
          <Link href="/dashboard" className="text-gold underline">
            Back to overview
          </Link>
        </p>
      </div>
    );
  }

  return <IntelligenceDashboard bundle={bundle} activeRole={role} />;
}

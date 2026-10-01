import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, withDbTimeout } from "@/db/client";
import { athletes } from "@/db/schema";
import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";
import { RetrySurfaceButton } from "@/components/athlete-houze/RetrySurfaceButton";
import { PassportWorkspace } from "@/components/passport/PassportWorkspace";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { getAthletePassport } from "@/lib/passport";
import { PASSPORT_REVIEW_RESOURCE } from "@/lib/passport/authorize-passport-entity";
import { resolvePassportTab } from "@/lib/passport/passport-tabs";
import type { AthletePassportBundle } from "@/lib/passport/types";

export const dynamic = "force-dynamic";

export default async function PassportDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const access = await requirePageAthleteAccess({ resource: "journey" });
  if (access.athleteId === DEMO_ATHLETE_ID) {
    redirect("/dashboard/access-denied");
  }

  const tab = resolvePassportTab((await searchParams).tab);

  /*
   * Authoring rights come from the stored relationship, so a linked parent can
   * review the passport without gaining the athlete's authoring scope, and an
   * athlete never appears as their own reviewer.
   */
  const canManage = access.effectiveScope.write.includes("passport_config");
  const canReview =
    access.relationship.relationshipType !== "athlete_self" &&
    access.effectiveScope.read.includes(PASSPORT_REVIEW_RESOURCE);

  let bundle: AthletePassportBundle | null = null;
  let displayName = "Your passport";

  try {
    const [loaded, athleteRow] = await Promise.all([
      withDbTimeout(getAthletePassport(db, access.athleteId), 8_000, "Passport"),
      withDbTimeout(
        db
          .select({ displayName: athletes.displayName })
          .from(athletes)
          .where(eq(athletes.id, access.athleteId))
          .limit(1),
        6_000,
        "Passport",
      ),
    ]);
    bundle = loaded;
    displayName =
      loaded.passport?.displayName ??
      athleteRow[0]?.displayName ??
      displayName;
  } catch {
    bundle = null;
  }

  if (!bundle) {
    return (
      <AthleteSurfaceState
        kind="server-error"
        title="Passport could not load"
        body="This is a temporary problem, not a missing passport. Retry shortly. Nothing was published, shared, or changed."
      >
        <RetrySurfaceButton />
        <Link
          href="/dashboard"
          className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Back to Home
        </Link>
      </AthleteSurfaceState>
    );
  }

  return (
    <PassportWorkspace
      athleteId={access.athleteId}
      displayName={displayName}
      activeTab={tab}
      bundle={bundle}
      canManage={canManage}
      canReview={canReview}
    />
  );
}

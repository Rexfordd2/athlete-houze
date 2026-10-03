import Link from "next/link";
import { db, withDbTimeout } from "@/db/client";
import { databaseOperationDeadlineMs } from "@/db/loopback-connect-timeout";
import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";
import { RetrySurfaceButton } from "@/components/athlete-houze/RetrySurfaceButton";
import {
  AthleteGraphWorkspace,
  type AthleteGraphTabContent,
} from "@/components/dashboard/AthleteGraphWorkspace";
import { getAthleteGraph } from "@/lib/athlete-graph/get-athlete-graph";
import {
  graphAudienceForRelationship,
  resolveAthleteGraphTab,
} from "@/lib/athlete-graph/graph-tabs";
import {
  loadGraphEvidenceTab,
  loadGraphProfileTab,
  loadGraphProgressTab,
} from "@/lib/athlete-graph/load-graph-tab";
import { loadGraphSourcesTab } from "@/lib/athlete-graph/load-graph-sources";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AthleteGraphPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const access = await requirePageAthleteAccess({ resource: "journey" });
  if (access.athleteId === DEMO_ATHLETE_ID) {
    redirect("/dashboard/access-denied");
  }

  const tab = resolveAthleteGraphTab((await searchParams).tab);

  /*
   * Read scopes come from the caller's stored relationship, so a linked coach
   * never sees athlete-private rows. Each tab loads only its own bounded
   * queries instead of assembling the whole graph on every visit.
   */
  const graphAccess = {
    authorizedAthleteId: access.athleteId,
    audience: graphAudienceForRelationship(access.relationship.relationshipType),
    actorUserId: access.user.id,
  };

  let identity: Awaited<ReturnType<typeof loadGraphProfileTab>> = null;
  let content: AthleteGraphTabContent | null = null;
  let loadFailed = false;

  const profileDeadline = databaseOperationDeadlineMs(process.env.DATABASE_URL, 6_000);
  const assemblyDeadline = databaseOperationDeadlineMs(process.env.DATABASE_URL, 8_000);

  try {
    if (tab === "evidence") {
      const [profile, evidence] = await Promise.all([
        withDbTimeout(loadGraphProfileTab(db, access.athleteId), profileDeadline, "Athlete Graph"),
        withDbTimeout(loadGraphEvidenceTab(db, graphAccess), profileDeadline, "Athlete Graph"),
      ]);
      identity = profile;
      content = { tab: "evidence", ...evidence };
    } else if (tab === "sources") {
      const [profile, sources] = await Promise.all([
        withDbTimeout(loadGraphProfileTab(db, access.athleteId), profileDeadline, "Athlete Graph"),
        withDbTimeout(loadGraphSourcesTab(db, access.athleteId, graphAccess.audience), profileDeadline, "Athlete Graph"),
      ]);
      identity = profile;
      content = { tab: "sources", ...sources };
    } else if (tab === "progress") {
      const [profile, progress, graph] = await Promise.all([
        withDbTimeout(loadGraphProfileTab(db, access.athleteId), profileDeadline, "Athlete Graph"),
        withDbTimeout(loadGraphProgressTab(db, graphAccess), profileDeadline, "Athlete Graph"),
        withDbTimeout(getAthleteGraph(db, access.athleteId), assemblyDeadline, "Athlete Graph")
          .then((value) => value)
          .catch(() => null),
      ]);
      identity = profile;
      content = {
        tab: "progress",
        momentum: graph?.momentum ?? null,
        trends: progress.trends,
        barriers: progress.barriers,
      };
    } else {
      identity = await withDbTimeout(
        loadGraphProfileTab(db, access.athleteId),
        profileDeadline,
        "Athlete Graph",
      );
      if (identity) {
        content = {
          tab: "profile",
          identity,
          canEdit: access.effectiveScope.write.includes("progressive_profile"),
        };
      }
    }
  } catch {
    loadFailed = true;
  }

  if (loadFailed) {
    return (
      <AthleteSurfaceState
        kind="server-error"
        title="Athlete Graph could not load"
        body="This is a temporary problem, not a missing profile. Retry shortly. Your Recruiting FitMap and saved work are unchanged."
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

  if (!identity || !content) {
    return (
      <AthleteSurfaceState
        kind="empty"
        title="No graph records yet"
        body="Your profile is connected. Graph details appear as training, recruiting, and proof records are added. This empty module does not send you through Setup."
      >
        <Link
          href="/dashboard/recruiting-board"
          className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Open Recruiting Board
        </Link>
      </AthleteSurfaceState>
    );
  }

  return (
    <AthleteGraphWorkspace
      athleteId={access.athleteId}
      displayName={identity.displayName}
      activeTab={tab}
      content={content}
    />
  );
}

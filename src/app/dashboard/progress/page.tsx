import { db, withDbTimeout } from "@/db/client";
import { AthleteProgressSummary } from "@/components/athlete-houze/AthleteProgressSummary";
import {
  buildAthleteProgressSummary,
  progressEventsFromSignals,
} from "@/lib/athlete-experience";
import { loadJourneyOverview } from "@/lib/athlete-journey";
import { loadSupportTeamOverview } from "@/lib/support-team";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { redirect } from "next/navigation";
import Link from "next/link";

export const dynamic = "force-dynamic";

async function safeLoad<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await withDbTimeout(fn(), 6_000, "progress data");
  } catch {
    return null;
  }
}

export default async function AthleteProgressPage() {
  const access = await requirePageAthleteAccess({ resource: "journey" });
  if (access.athleteId === DEMO_ATHLETE_ID) {
    redirect("/dashboard/setup");
  }
  const athleteId = access.athleteId;

  const [journey, support] = await Promise.all([
    safeLoad(() =>
      loadJourneyOverview(
        db,
        {
          authorizedAthleteId: athleteId,
          audience: "athlete_self",
          actorLabel: "dashboard:progress",
        },
        { filmStatus: null },
      ),
    ),
    safeLoad(() =>
      loadSupportTeamOverview({
        athleteId,
        principal: { kind: "athlete", athleteId },
      }),
    ),
  ]);

  const events = progressEventsFromSignals({
    journeyDecisionAts: (journey?.decisions ?? [])
      .filter((d) => d.whatChanged !== "no_change")
      .map((d) => ({ id: d.decisionId, at: d.reviewDate })),
    supportCheckInAts: (support?.checkIns ?? []).map((c) => c.submittedAt),
    engagementAts: (support?.checkIns ?? []).map((c) => c.submittedAt),
  });

  const model = buildAthleteProgressSummary({ events });

  return (
    <div className="space-y-6 overflow-x-hidden">
      <AthleteProgressSummary model={model} />
      {!journey && !support ? (
        <div role="status" className="glass-hud hud-bracket rounded-sm p-4 sm:p-6">
          <p className="text-sm text-muted">
            Live Journey or Support data could not load. Progress stays empty until
            events are recorded — your{" "}
            <Link href="/dashboard/recruiting-board" className="text-gold underline">
              Recruiting Board
            </Link>{" "}
            and profile are unchanged.
          </p>
        </div>
      ) : null}
    </div>
  );
}

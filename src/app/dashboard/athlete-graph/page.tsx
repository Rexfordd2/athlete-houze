import Link from "next/link";
import { db, withDbTimeout } from "@/db/client";
import { AthleteGraphSummary } from "@/components/dashboard/AthleteGraphSummary";
import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";
import { RetrySurfaceButton } from "@/components/athlete-houze/RetrySurfaceButton";
import { MomentumGauge } from "@/components/dashboard/MomentumGauge";
import { getAthleteGraph } from "@/lib/athlete-graph/get-athlete-graph";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AthleteGraphPage() {
  const access = await requirePageAthleteAccess({ resource: "journey" });
  if (access.athleteId === DEMO_ATHLETE_ID) {
    redirect("/dashboard/access-denied");
  }

  let graph: Awaited<ReturnType<typeof getAthleteGraph>> | null = null;
  let loadFailed = false;
  try {
    graph = await withDbTimeout(
      getAthleteGraph(db, access.athleteId),
      6_000,
      "Athlete Graph",
    );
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

  const context = graph?.context;
  const momentum = graph?.momentum;
  const profile = context?.profile;
  const athlete = context?.athlete;

  if (!profile || !athlete) {
    return (
      <AthleteSurfaceState
        kind="empty"
        title="No graph snapshot yet"
        body="Your profile is connected. Graph details appear as training, recruiting, and proof records are added. This empty module does not send you through Setup."
      >
        <Link
          href="/dashboard/profile"
          className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Open Profile
        </Link>
      </AthleteSurfaceState>
    );
  }

  return (
    <div className="space-y-6 overflow-x-hidden">
      <AthleteGraphSummary
        displayName={athlete.displayName}
        gradYear={athlete.gradYear}
        archetype={profile.archetype}
        brandLane={profile.brandLane}
        strengths={profile.strengths}
        weaknesses={profile.weaknesses}
        targetSchools={context?.targetSchoolNames ?? []}
        momentumSignals={[
          ...(momentum?.performance.topSignals ?? []),
          ...(momentum?.recruiting.topSignals ?? []),
        ]}
      />
      {momentum ? (
        <section className="glass-hud rounded-sm p-6">
          <p className="mb-6 font-hud text-xs uppercase tracking-[0.2em] text-muted">
            Momentum
          </p>
          <div className="grid grid-cols-2 gap-6 md:grid-cols-5">
            <MomentumGauge label="Performance" momentum={momentum.performance} />
            <MomentumGauge label="Content" momentum={momentum.content} accent="electric" />
            <MomentumGauge label="Audience" momentum={momentum.audience} accent="emerald" />
            <MomentumGauge label="Recruiting" momentum={momentum.recruiting} />
            <MomentumGauge label="Opportunity" momentum={momentum.opportunity} accent="electric" />
          </div>
        </section>
      ) : (
        <AthleteSurfaceState
          kind="empty"
          title="No momentum scores yet"
          body="Scores appear after enough training, content, and recruiting evidence is on your graph."
        />
      )}
    </div>
  );
}

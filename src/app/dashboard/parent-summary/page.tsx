import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { getOwnershipStore } from "@/lib/auth";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";
import { buildParentSummaryModel } from "@/lib/launch-fulfillment/parent-summary";
import { buildFourteenDayPlan } from "@/lib/launch-fulfillment/plan";
import { getProofSprintCaseForAthlete } from "@/lib/launch-fulfillment/store";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function ParentSummaryPage() {
  const access = await requirePageAthleteAccess({ resource: "journey" });
  const stored = await getProofSprintCaseForAthlete(access.athleteId).catch(() => null);
  const athlete = await getOwnershipStore().findAthleteById(access.athleteId);

  if (!stored) {
    return (
      <AthleteSurfaceState
        kind="empty"
        title="Parent summary is not available yet"
        body="The authorized parent summary appears after the Opportunity Scan is saved to this athlete record. It is not a public link."
      >
        <Link
          href="/dashboard"
          className="inline-flex min-h-11 items-center font-hud text-xs uppercase tracking-wider text-gold"
        >
          Back to Home
        </Link>
      </AthleteSurfaceState>
    );
  }

  const model = buildParentSummaryModel({
    athleteDisplayName: athlete?.displayName ?? "Athlete",
    state: stored.state,
    planTasks: buildFourteenDayPlan([]),
  });

  return (
    <div className="space-y-6 print:text-black" data-lifecycle={model.lifecycleLabel}>
      <header className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold print:text-black">
          Authorized family summary
        </p>
        <h1 className="font-display text-3xl text-white print:text-black">
          Parent summary · {model.athleteDisplayName}
        </h1>
        <p className="text-sm text-muted print:text-black">
          {model.accessPathLabel} · {model.lifecycleLabel}. This page requires an authorized
          relationship. Do not paste it into a public URL.
        </p>
      </header>

      {model.generatedDraftNotice ? (
        <GlassPanel className="border border-orange-500/30 bg-orange-500/5 p-4 text-sm text-orange-100 print:text-black">
          {model.generatedDraftNotice}
        </GlassPanel>
      ) : null}

      <GlassPanel className="space-y-3 p-5">
        <h2 className="font-display text-2xl text-white print:text-black">Situation</h2>
        <p className="text-sm leading-relaxed text-white/90 print:text-black">{model.situation}</p>
      </GlassPanel>

      <GlassPanel className="space-y-3 p-5">
        <h2 className="font-display text-2xl text-white print:text-black">Shortlist rationale</h2>
        <p className="text-sm leading-relaxed text-white/90 print:text-black">
          {model.shortlistRationale}
        </p>
      </GlassPanel>

      <GlassPanel className="space-y-3 p-5">
        <h2 className="font-display text-2xl text-white print:text-black">Missing proof</h2>
        {model.missingProof.length === 0 ? (
          <p className="text-sm text-muted print:text-black">
            Proof gaps will list here from the saved recruiting checklist.
          </p>
        ) : (
          <ul className="list-disc space-y-1 pl-5 text-sm text-white/90 print:text-black">
            {model.missingProof.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
      </GlassPanel>

      <GlassPanel className="space-y-3 p-5">
        <h2 className="font-display text-2xl text-white print:text-black">Next steps</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-white/90 print:text-black">
          {model.nextSteps.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p className="text-xs text-muted print:text-black">{model.clock.trigger}</p>
        {model.clock.dueAt ? (
          <p className="text-xs text-white/80 print:text-black">Due {model.clock.dueAt}</p>
        ) : null}
      </GlassPanel>
    </div>
  );
}

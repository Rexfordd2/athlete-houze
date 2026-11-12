import Link from "next/link";
import { db, withDbTimeout } from "@/db/client";
import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";
import { RetrySurfaceButton } from "@/components/athlete-houze/RetrySurfaceButton";
import { FamilySummaryPanel } from "@/components/support-team/FamilySummaryPanel";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { getOwnershipStore } from "@/lib/auth";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { buildParentSummaryModel } from "@/lib/launch-fulfillment/parent-summary";
import { buildCasePlan } from "@/lib/launch-fulfillment/plan";
import { loadCaseEvidence } from "@/lib/launch-fulfillment/case-records";
import { getProofSprintCaseForAthlete } from "@/lib/launch-fulfillment/store";
import {
  SUPPORT_BOARD_READ_RESOURCE,
  resolveSupportBoardCaller,
} from "@/lib/support-team/board-access";
import {
  loadParentCoachBoard,
  type ParentCoachBoardModel,
} from "@/lib/support-team/load-board";
import { deriveYouthStatus } from "@/lib/support-team/youth-status";

export const dynamic = "force-dynamic";

/**
 * Printable family summary.
 *
 * This is built from the athlete's own saved records, so a family with no
 * Proof Sprint case still gets a real page. Sprint obligations remain reachable
 * as a subsection for the families who actually have one.
 */
export default async function ParentSummaryPage() {
  const access = await requirePageAthleteAccess({
    resource: SUPPORT_BOARD_READ_RESOURCE,
  });
  const athlete = await getOwnershipStore().findAthleteById(access.athleteId);

  let board: ParentCoachBoardModel | null = null;
  try {
    const caller = await resolveSupportBoardCaller(db, access, access.athleteId);
    const youth = await deriveYouthStatus(db, {
      athleteId: access.athleteId,
      classification: athlete?.classification ?? "adult",
      gradYear: athlete?.gradYear ?? new Date().getUTCFullYear(),
    });
    board = await withDbTimeout(
      loadParentCoachBoard(db, {
        caller,
        athleteDisplayName: athlete?.displayName ?? "Athlete",
        isYouth: youth.isYouth,
        youthExplanation: youth.explanation,
        since: athlete?.createdAt ?? null,
      }),
      8_000,
      "Family summary",
    );
  } catch {
    board = null;
  }

  if (!board) {
    return (
      <AthleteSurfaceState
        kind="server-error"
        title="The family summary could not load"
        body="This is a temporary problem, not a missing record. Your check-ins and team members are unchanged. Retry shortly."
      >
        <RetrySurfaceButton />
        <Link
          href="/dashboard/support-team"
          className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Back to Parent/Coach Board
        </Link>
      </AthleteSurfaceState>
    );
  }

  const family =
    access.relationship.relationshipType === "athlete_self" ||
    access.relationship.relationshipType === "guardian";
  const sprint = family
    ? await getProofSprintCaseForAthlete(access.athleteId).catch(() => null)
    : null;
  const sprintFacts = sprint
    ? await loadCaseEvidence({
        athleteId: access.athleteId,
        recruitingSessionId: sprint.state.recruitingSessionId,
      })
    : null;
  const sprintModel =
    sprint && sprintFacts
      ? buildParentSummaryModel({
          athleteDisplayName: board.athleteDisplayName,
          state: sprint.state,
          planTasks: buildCasePlan(sprintFacts).tasks,
          missingProof: sprintFacts.proofGaps.map((gap) => gap.whatIsMissing),
        })
      : null;

  return (
    <div className="space-y-6 print:text-black">
      <header className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold print:text-black">
          Authorized family summary
        </p>
        <h1 className="font-display text-3xl text-white print:text-black">
          {board.athleteDisplayName}
        </h1>
        <p className="text-sm text-muted print:text-black">
          This page requires an authorized relationship to this athlete. Do not
          paste it into a public URL.
        </p>
      </header>

      <FamilySummaryPanel
        summary={board.familySummary}
        heading="Where things stand"
      />

      {board.familySummary.recentCheckIns.length > 0 ? (
        <GlassPanel className="space-y-3 print:border-none print:bg-transparent">
          <h2 className="font-hud text-xs uppercase tracking-[0.18em] text-gold print:text-black">
            Recent check-ins
          </h2>
          <ul className="space-y-4">
            {board.familySummary.recentCheckIns.map((checkIn) => (
              <li key={checkIn.id}>
                <p className="text-sm text-white print:text-black">
                  {checkIn.kindLabel} ·{" "}
                  {new Date(checkIn.submittedAt).toLocaleDateString()}
                </p>
                <dl className="mt-1 space-y-1 text-sm">
                  {checkIn.lines.map((line) => (
                    <div key={line.label}>
                      <dt className="text-xs uppercase tracking-wide text-muted print:text-black">
                        {line.label}
                      </dt>
                      <dd className="text-white/85 print:text-black">
                        {line.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        </GlassPanel>
      ) : null}

      {sprintModel ? (
        <GlassPanel
          className="space-y-3 print:border-none print:bg-transparent"
          data-service-status={sprintModel.lifecycleLabel}
        >
          <h2 className="font-hud text-xs uppercase tracking-[0.18em] text-gold print:text-black">
            Proof Sprint commitment
          </h2>
          <p className="text-sm text-muted print:text-black">
            {sprintModel.accessPathLabel} · {sprintModel.lifecycleLabel}
          </p>
          <p className="text-sm text-white/80 print:text-black">{sprintModel.statusDetail}</p>
          {sprintModel.generatedDraftNotice ? (
            <p className="rounded-sm border border-orange-500/30 bg-orange-500/5 p-3 text-sm text-orange-100 print:text-black">
              {sprintModel.generatedDraftNotice}
            </p>
          ) : null}
          <p className="text-sm leading-relaxed text-white/90 print:text-black">
            {sprintModel.situation}
          </p>
          <p className="text-sm leading-relaxed text-white/90 print:text-black">
            {sprintModel.shortlistRationale}
          </p>
          {sprintModel.missingProof.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5 text-sm text-white/90 print:text-black">
              {sprintModel.missingProof.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ) : null}
          <ul className="list-disc space-y-1 pl-5 text-sm text-white/90 print:text-black">
            {sprintModel.nextSteps.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className="text-xs text-muted print:text-black">
            {sprintModel.clock.trigger}
          </p>
          {sprintModel.clock.dueAt ? (
            <p className="text-xs text-white/80 print:text-black">
              Due {new Date(sprintModel.clock.dueAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC
            </p>
          ) : null}
        </GlassPanel>
      ) : null}

      <Link
        href="/dashboard/support-team"
        prefetch={false}
        className="inline-flex min-h-11 items-center text-sm text-electric hover:underline print:hidden"
      >
        Back to Parent/Coach Board
      </Link>
    </div>
  );
}

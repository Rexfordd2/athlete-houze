import Link from "next/link";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { getOwnershipStore } from "@/lib/auth";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";
import { RECRUITING_FITMAP_PATH } from "@/lib/athlete-houze/athlete-nav";
import { COMPLIMENTARY_TEAM_ACCESS, PROOF_SPRINT, resolveReviewSchedulingHref } from "@/lib/launch";
import {
  deriveLifecycle,
  deriveServiceStatus,
  isManuallyChecked,
  serviceNextAction,
  SERVICE_STATUS_LABEL,
} from "@/lib/launch-fulfillment/lifecycle";
import { buildFourteenDayPlan } from "@/lib/launch-fulfillment/plan";
import { getProofSprintCaseForAthlete } from "@/lib/launch-fulfillment/store";
import { ServiceStatusRail } from "@/components/launch/ServiceStatusRail";
import {
  FamilyDeliveryAcknowledgement,
  FamilyReviewRequestButton,
  FamilyTaskToggle,
} from "@/components/launch/ProofSprintControls";

export const dynamic = "force-dynamic";

export default async function ProofSprintFamilyPage() {
  const access = await requirePageAthleteAccess({ resource: "journey" });
  const stored = await getProofSprintCaseForAthlete(access.athleteId).catch(() => null);
  const athlete = await getOwnershipStore().findAthleteById(access.athleteId);
  const schedulingHref = resolveReviewSchedulingHref();

  if (!stored) {
    return (
      <AthleteSurfaceState
        kind="empty"
        title="No Proof Sprint case yet"
        body="Save your Opportunity Scan after account and required consent. Approved first-team cases are complimentary — payment is not required."
      >
        <Link
          href="/opportunity-scan"
          className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Start the free scan
        </Link>
      </AthleteSurfaceState>
    );
  }

  const lifecycle = deriveLifecycle(stored.state);
  const serviceStatus = deriveServiceStatus(stored.state);
  const next = serviceNextAction(stored.state);
  const tasks = buildFourteenDayPlan([]);
  const canAcknowledge =
    serviceStatus === "delivered" &&
    !stored.state.deliveryAcknowledgement.acknowledgedAt &&
    (access.relationship.relationshipType === "athlete_self" ||
      access.relationship.relationshipType === "guardian");

  return (
    <div
      className="space-y-6"
      data-athlete-id={access.athleteId}
      data-lifecycle={lifecycle}
      data-service-status={serviceStatus}
    >
      <header className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">Guided beta</p>
        <h1 className="font-display text-3xl text-white">{PROOF_SPRINT.name}</h1>
        <p className="text-sm text-muted">
          {athlete?.displayName ?? "Athlete"} · {SERVICE_STATUS_LABEL[serviceStatus]} · complimentary team case
        </p>
      </header>

      <ServiceStatusRail status={serviceStatus} />

      <GlassPanel className="space-y-3 border border-gold/30 bg-gold/5 p-5">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">What matters now</p>
        <p className="text-lg text-white">{next.title}</p>
        <p className="text-sm text-muted">{next.reason}</p>
        {stored.state.dueAt ? (
          <p className="text-sm text-white/85">
            Due {new Date(stored.state.dueAt).toLocaleString()} · clock started{" "}
            {stored.state.clockStartedAt
              ? new Date(stored.state.clockStartedAt).toLocaleString()
              : "after operator acceptance"}
          </p>
        ) : (
          <p className="text-sm text-white/85">{COMPLIMENTARY_TEAM_ACCESS.clockTrigger}</p>
        )}
      </GlassPanel>

      <GlassPanel className="space-y-3 p-5">
        <h2 className="font-display text-2xl text-white">Deliverables</h2>
        <ul className="space-y-2 text-sm">
          {PROOF_SPRINT.deliverables.map((item, index) => {
            const key = (
              ["athleteGraph", "fitmap", "plan", "checklist", "parentSummary", "review"] as const
            )[index];
            const checked = key ? isManuallyChecked(stored.state.approvals[key]) : false;
            return (
              <li key={item} className="flex justify-between gap-3 border-t border-white/10 pt-2 first:border-t-0 first:pt-0">
                <span className="text-white/90">{item}</span>
                <span className={checked ? "text-emerald-200" : "text-muted"}>
                  {checked
                    ? `Checked · ${stored.state.approvals[key]?.evidence?.sourceLabel ?? "recorded evidence"}`
                    : "Draft"}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link href="/dashboard/athlete-graph" className="font-hud text-xs uppercase tracking-wider text-gold">
            Athlete Graph
          </Link>
          <Link href={RECRUITING_FITMAP_PATH} className="font-hud text-xs uppercase tracking-wider text-gold">
            Recruiting FitMap
          </Link>
          <Link href="/dashboard/parent-summary" className="font-hud text-xs uppercase tracking-wider text-gold">
            Parent summary
          </Link>
        </div>
      </GlassPanel>

      <GlassPanel className="space-y-3 p-5">
        <h2 className="font-display text-2xl text-white">14-day action plan</h2>
        <p className="text-sm text-muted">
          Tasks stay checkable. Outreach remains draft-only. No automatic coach contact.
        </p>
        <ul className="space-y-3">
          {tasks.map((task) => (
            <li key={task.id}>
              <FamilyTaskToggle
                athleteId={access.athleteId}
                taskId={task.id}
                completed={Boolean(stored.state.taskCompletion[task.id])}
                label={`Day ${task.day}: ${task.title}`}
              />
              <p className="ml-7 text-xs text-muted">{task.how}</p>
            </li>
          ))}
        </ul>
      </GlassPanel>

      <GlassPanel className="space-y-3 p-5">
        <h2 className="font-display text-2xl text-white">20-minute review</h2>
        <p className="text-sm text-muted">
          Status: {stored.state.reviewScheduling.status.replaceAll("_", " ")}. This is not an
          automated booking confirmation.
        </p>
        {canAcknowledge ? <FamilyDeliveryAcknowledgement athleteId={access.athleteId} /> : null}
        {stored.state.deliveryAcknowledgement.acknowledgedAt ? (
          <p className="text-sm text-emerald-200">Delivery acknowledgement is recorded.</p>
        ) : null}
        {schedulingHref ? (
          <a href={schedulingHref} className="inline-flex min-h-11 items-center font-hud text-xs uppercase tracking-wider text-gold">
            Open the configured scheduling link
          </a>
        ) : (
          <FamilyReviewRequestButton athleteId={access.athleteId} />
        )}
      </GlassPanel>
    </div>
  );
}

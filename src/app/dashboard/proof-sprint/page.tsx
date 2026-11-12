import Link from "next/link";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { getOwnershipStore } from "@/lib/auth";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";
import { RECRUITING_FITMAP_PATH } from "@/lib/athlete-houze/athlete-nav";
import { PROOF_SPRINT, resolveReviewSchedulingHref } from "@/lib/launch";
import {
  accessPathLabel,
  casePaymentSummary,
  clockTriggerCopy,
  deriveLifecycle,
  deriveServiceStatus,
  isCommercialCase,
  isManuallyChecked,
  serviceNextAction,
  SERVICE_STATUS_LABEL,
  type ProofSprintCaseState,
} from "@/lib/launch-fulfillment/lifecycle";
import { formatCents } from "@/lib/launch-fulfillment/payments";
import { buildCasePlan } from "@/lib/launch-fulfillment/plan";
import { loadCaseEvidence } from "@/lib/launch-fulfillment/case-records";
import { getProofSprintCaseForAthlete } from "@/lib/launch-fulfillment/store";
import { ServiceStatusRail } from "@/components/launch/ServiceStatusRail";
import {
  FamilyDeliveryAcknowledgement,
  FamilyReviewRequestButton,
  FamilyTaskToggle,
} from "@/components/launch/ProofSprintControls";

export const dynamic = "force-dynamic";

function when(value: string): string {
  return new Date(value).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }) + " UTC";
}

function familyPaymentLine(state: ProofSprintCaseState): string {
  if (!isCommercialCase(state)) {
    return "Complimentary team case. No payment is collected.";
  }
  const summary = casePaymentSummary(state);
  switch (summary.status) {
    case "paid_offline":
      return `Paid in person: ${formatCents(summary.netCents)} recorded by Athlete Houze.`;
    case "deposit_recorded":
      return `Deposit of ${formatCents(summary.netCents)} recorded. ${formatCents(summary.balanceDueCents)} is due in person before work starts.`;
    case "refunded":
      return `Refund of ${formatCents(summary.refundedCents)} recorded.`;
    default:
      return `${formatCents(state.priceCents)} is paid in person at your appointment. Nothing is charged online, and no payment link is sent.`;
  }
}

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
        body={`Save your Opportunity Scan after account and required consent. The ${PROOF_SPRINT.priceLabel} Proof Sprint is reserved through an in-person consultation and paid in person — never online. Approved team cohorts may receive a complimentary case.`}
      >
        <Link
          href="/opportunity-scan"
          className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Start the free scan
        </Link>
        <Link
          href="/proof-sprint"
          className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 font-hud text-xs uppercase tracking-wider text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          How the Proof Sprint works
        </Link>
      </AthleteSurfaceState>
    );
  }

  const { state } = stored;
  const lifecycle = deriveLifecycle(state);
  const serviceStatus = deriveServiceStatus(state);
  const next = serviceNextAction(state);
  const facts = await loadCaseEvidence({
    athleteId: access.athleteId,
    recruitingSessionId: state.recruitingSessionId,
  });
  const plan = buildCasePlan(facts);
  const family =
    access.relationship.relationshipType === "athlete_self" ||
    access.relationship.relationshipType === "guardian";
  const canAcknowledge = serviceStatus === "delivered" && !state.deliveryAcknowledgement.acknowledgedAt && family;
  const closed = lifecycle === "refunded";

  return (
    <div
      className="space-y-6"
      data-athlete-id={access.athleteId}
      data-lifecycle={lifecycle}
      data-service-status={serviceStatus}
      data-access-path={state.accessPath}
    >
      <header className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">Guided service</p>
        <h1 className="font-display text-3xl text-white">{PROOF_SPRINT.name}</h1>
        <p className="text-sm text-muted">
          {athlete?.displayName ?? "Athlete"} · {SERVICE_STATUS_LABEL[serviceStatus]} · {accessPathLabel(state)}
        </p>
      </header>

      <ServiceStatusRail status={serviceStatus} />

      <GlassPanel className="space-y-3 border border-gold/30 bg-gold/5 p-5">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">What matters now</p>
        <p className="text-lg text-white">{next.title}</p>
        <p className="text-sm text-muted">{next.reason}</p>
        {state.clockStartedAt && state.dueAt ? (
          <p className="text-sm text-white/85">
            Clock started {when(state.clockStartedAt)} · due {when(state.dueAt)}
          </p>
        ) : closed ? null : (
          <p className="text-sm text-white/85">{clockTriggerCopy(state)}</p>
        )}
      </GlassPanel>

      {family ? (
        <GlassPanel className="space-y-2 p-5" data-family-payment>
          <h2 className="font-display text-2xl text-white">Reservation</h2>
          <p className="text-sm text-white/90">{familyPaymentLine(state)}</p>
          {state.appointment ? (
            <p className="text-sm text-white/90">
              Appointment: {when(state.appointment.scheduledFor)} · {state.appointment.locationLabel}
            </p>
          ) : isCommercialCase(state) && !closed ? (
            <p className="text-sm text-muted">Your appointment time will appear here once it is reserved.</p>
          ) : null}
        </GlassPanel>
      ) : null}

      <GlassPanel className="space-y-3 p-5">
        <h2 className="font-display text-2xl text-white">Deliverables</h2>
        <ul className="space-y-2 text-sm">
          {PROOF_SPRINT.deliverables.map((item, index) => {
            const key = (
              ["athleteGraph", "fitmap", "plan", "checklist", "parentSummary", "review"] as const
            )[index];
            const checked = key ? isManuallyChecked(state.approvals[key]) : false;
            return (
              <li
                key={item}
                data-deliverable={key}
                className="flex justify-between gap-3 border-t border-white/10 pt-2 first:border-t-0 first:pt-0"
              >
                <span className="text-white/90">{item}</span>
                <span className={checked ? "text-emerald-200" : "text-muted"}>
                  {checked
                    ? `Checked · ${state.approvals[key]?.evidence?.sourceLabel ?? "recorded evidence"}`
                    : "Not checked yet"}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link href="/dashboard/athlete-graph" className="inline-flex min-h-11 items-center font-hud text-xs uppercase tracking-wider text-gold">
            Athlete Graph
          </Link>
          <Link href={RECRUITING_FITMAP_PATH} className="inline-flex min-h-11 items-center font-hud text-xs uppercase tracking-wider text-gold">
            Recruiting FitMap
          </Link>
          <Link href="/dashboard/parent-summary" className="inline-flex min-h-11 items-center font-hud text-xs uppercase tracking-wider text-gold">
            Parent summary
          </Link>
        </div>
      </GlassPanel>

      <GlassPanel className="space-y-3 p-5" data-fourteen-day-plan>
        <h2 className="font-display text-2xl text-white">14-day action plan</h2>
        <p className="text-sm text-white/85" data-plan-basis>{plan.basis}</p>
        <p className="text-sm text-muted">
          Tasks stay checkable. Outreach remains draft-only. No automatic coach contact.
        </p>
        <ul className="space-y-3">
          {plan.tasks.map((task) => (
            <li key={task.id}>
              <FamilyTaskToggle
                athleteId={access.athleteId}
                taskId={task.id}
                completed={Boolean(state.taskCompletion[task.id])}
                label={`Day ${task.day}: ${task.title}`}
              />
              <p className="ml-7 text-xs text-muted">{task.why} {task.how}</p>
            </li>
          ))}
        </ul>
      </GlassPanel>

      <GlassPanel className="space-y-3 p-5">
        <h2 className="font-display text-2xl text-white">20-minute review</h2>
        <p className="text-sm text-muted">
          Status: {state.reviewScheduling.status.replaceAll("_", " ")}
          {state.reviewScheduling.reviewAt ? ` · ${when(state.reviewScheduling.reviewAt)}` : ""}. This is not an
          automated booking confirmation.
        </p>
        {canAcknowledge ? <FamilyDeliveryAcknowledgement athleteId={access.athleteId} /> : null}
        {state.deliveryAcknowledgement.acknowledgedAt ? (
          <p className="text-sm text-emerald-200">Delivery acknowledgement is recorded.</p>
        ) : null}
        {closed || state.reviewScheduling.status !== "not_requested" ? null : schedulingHref ? (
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

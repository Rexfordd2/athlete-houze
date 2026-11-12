import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { requireOperatorCredentialPage } from "@/lib/dev/require-operator-ui";
import { getOwnershipStore } from "@/lib/auth";
import { listProofSprintCases } from "@/lib/launch-fulfillment/store";
import { loadCaseEvidence } from "@/lib/launch-fulfillment/case-records";
import { PROOF_SPRINT } from "@/lib/launch";
import {
  accessPathLabel,
  canOperatorAccept,
  casePaymentSummary,
  clockTriggerCopy,
  DELIVERABLE_KEYS,
  deriveServiceStatus,
  hasCheckedAge,
  isCommercialCase,
  isManuallyChecked,
  SERVICE_STATUS_LABEL,
} from "@/lib/launch-fulfillment/lifecycle";
import { buildCasePlan } from "@/lib/launch-fulfillment/plan";
import { buildParentSummaryModel } from "@/lib/launch-fulfillment/parent-summary";
import { computeProofSprintCommercialMetrics } from "@/lib/launch-fulfillment/metrics";
import {
  formatCents,
  OFFLINE_PAYMENT_METHOD_LABEL,
  type CasePaymentStatus,
} from "@/lib/launch-fulfillment/payments";
import { endOperatorSessionAction } from "@/app/actions/operator-unlock-actions";
import { ServiceStatusRail } from "@/components/launch/ServiceStatusRail";
import {
  OperatorAcceptButton,
  OperatorDeliverButton,
  OperatorEvidenceApprovalForm,
  OperatorScheduleForm,
} from "@/components/launch/ProofSprintControls";
import {
  OperatorAppointmentForm,
  OperatorEligibilityForm,
  OperatorOfflinePaymentForm,
  OperatorOpenCaseForm,
  OperatorRefundForm,
  OperatorReviewCompletedForm,
  OperatorVoidEntryForm,
} from "@/components/launch/ProofSprintOperatorForms";

export const dynamic = "force-dynamic";

const DELIVERABLE_LABEL: Record<(typeof DELIVERABLE_KEYS)[number], string> = {
  athleteGraph: "Athlete Graph",
  fitmap: "FitMap",
  plan: "14-day plan",
  checklist: "Checklist",
  parentSummary: "Parent summary",
  review: "20-minute review",
};

const PAYMENT_LABEL: Record<CasePaymentStatus, string> = {
  paid_offline: "Paid in person · verified",
  deposit_recorded: "Deposit recorded · balance due",
  not_collected: "Not collected",
  refunded: "Refunded",
  comped: "Complimentary · no payment",
};

function when(value: string | null | undefined): string {
  if (!value) return "Not yet";
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC"
    : "Not yet";
}

function percent(value: number | null): string {
  return value === null ? "No data yet" : `${Math.round(value * 100)}%`;
}

export default async function ProofSprintCasesPage() {
  await requireOperatorCredentialPage();
  let cases: Awaited<ReturnType<typeof listProofSprintCases>> = [];
  let loadFailed = false;
  try {
    cases = await listProofSprintCases();
  } catch {
    loadFailed = true;
  }
  const store = getOwnershipStore();
  const athletesById = new Map(
    await Promise.all(
      cases.map(async (entry) => [entry.athleteId, await store.findAthleteById(entry.athleteId)] as const),
    ),
  );
  const nameFor = (athleteId: string) => athletesById.get(athleteId)?.displayName ?? "Athlete";
  const now = new Date();
  const metrics = computeProofSprintCommercialMetrics(
    cases.map((entry) => ({
      packageId: entry.packageId,
      athleteId: entry.athleteId,
      athleteLabel: nameFor(entry.athleteId),
      rowPaymentStatus: entry.paymentStatus,
      state: entry.state,
    })),
    now,
  );

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">Operator</p>
        <h1 className="font-display text-3xl text-white">{PROOF_SPRINT.name} cases</h1>
        <p className="max-w-3xl text-sm text-muted">
          Payment is collected in person and recorded here only after you confirm it. This page
          never charges a card or sends a payment link. Drafts stay drafts until you approve them.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/dashboard" className="font-hud text-xs uppercase tracking-wider text-muted hover:text-gold">
            ← Dashboard
          </Link>
          <form action={endOperatorSessionAction}>
            <button
              type="submit"
              className="font-hud text-xs uppercase tracking-wider text-muted hover:text-gold"
            >
              End operator session
            </button>
          </form>
        </div>
      </header>

      <GlassPanel className="space-y-4 p-5" data-operator-metrics>
        <h2 className="font-display text-xl text-white">Revenue and delivery</h2>
        <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-muted">Paid athletes (verified, full price)</dt>
            <dd className="text-white" data-metric="paid-athletes">{metrics.paidAthletes}</dd>
          </div>
          <div>
            <dt className="text-muted">Deposit only</dt>
            <dd className="text-white" data-metric="deposit-only">{metrics.depositOnlyAthletes}</dd>
          </div>
          <div>
            <dt className="text-muted">Complimentary cases (not revenue)</dt>
            <dd className="text-white" data-metric="complimentary">{metrics.complimentaryCases}</dd>
          </div>
          <div>
            <dt className="text-muted">Refunded customers</dt>
            <dd className="text-white" data-metric="refunded">
              {metrics.refundedAthletes} · refund rate {percent(metrics.refundRate)}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Collected</dt>
            <dd className="text-white" data-metric="gross">{formatCents(metrics.grossCollectedCents)}</dd>
          </div>
          <div>
            <dt className="text-muted">Refunded</dt>
            <dd className="text-white" data-metric="refunded-amount">{formatCents(metrics.refundedCents)}</dd>
          </div>
          <div>
            <dt className="text-muted">Net revenue (collected minus refunds)</dt>
            <dd className="text-white" data-metric="net">{formatCents(metrics.netRevenueCents)}</dd>
          </div>
          <div>
            <dt className="text-muted">On-time delivery</dt>
            <dd className="text-white" data-metric="on-time">
              {percent(metrics.onTimeRate)} · {metrics.deliveredOnTime} on time, {metrics.deliveredLate} late,{" "}
              {metrics.overdueOpen} overdue open
            </dd>
          </div>
          <div>
            <dt className="text-muted">Open cases missing deliverables</dt>
            <dd className="text-white" data-metric="missing-deliverables">{metrics.missingDeliverableCases}</dd>
          </div>
          <div>
            <dt className="text-muted">Reserved, not yet collected</dt>
            <dd className="text-white" data-metric="not-collected">{metrics.notCollectedCases}</dd>
          </div>
        </dl>
        {metrics.unverifiedLegacyRows > 0 ? (
          <p role="status" className="text-sm text-orange-100">
            {metrics.unverifiedLegacyRows} older case row{metrics.unverifiedLegacyRows === 1 ? "" : "s"} show a
            payment status with no receipt entry. They are not counted as revenue until a receipt is recorded.
          </p>
        ) : null}
        <details className="rounded-sm border border-white/10 p-3 text-sm" data-receipt-ledger>
          <summary className="cursor-pointer font-hud text-xs uppercase tracking-wider text-gold">
            Receipt ledger ({metrics.ledger.length} entr{metrics.ledger.length === 1 ? "y" : "ies"})
          </summary>
          <p className="mt-2 text-xs text-muted">
            Reconcile this against your own receipt book. Voided entries stay listed.{" "}
            <a href="/dashboard/proof-sprint-cases/ledger" className="text-gold hover:underline">
              Download CSV
            </a>
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="text-muted">
                <tr>
                  <th scope="col" className="py-1 pr-3">Athlete</th>
                  <th scope="col" className="py-1 pr-3">Kind</th>
                  <th scope="col" className="py-1 pr-3">Amount</th>
                  <th scope="col" className="py-1 pr-3">Date</th>
                  <th scope="col" className="py-1 pr-3">Method</th>
                  <th scope="col" className="py-1 pr-3">Reference</th>
                  <th scope="col" className="py-1 pr-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {metrics.ledger.map((row) => (
                  <tr key={row.entryId} className="border-t border-white/5 text-white/90">
                    <td className="py-1 pr-3">{row.athleteLabel}</td>
                    <td className="py-1 pr-3">{row.kind}</td>
                    <td className="py-1 pr-3">{row.kind === "void" ? "—" : formatCents(row.amountCents)}</td>
                    <td className="py-1 pr-3">{row.collectedOn ?? row.recordedAt.slice(0, 10)}</td>
                    <td className="py-1 pr-3">{row.methodLabel ?? "—"}</td>
                    <td className="py-1 pr-3">{row.reference ?? "—"}</td>
                    <td className="py-1 pr-3">
                      {row.voided ? "Voided" : row.duplicateOf ? "Duplicate reference · not counted" : row.kind === "void" ? "Correction" : "Counted"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </GlassPanel>

      <GlassPanel className="space-y-3 p-5">
        <h2 className="font-display text-xl text-white">Open a case</h2>
        <p className="text-sm text-muted">
          Find a saved athlete record. Only names, positions, and class years are shown here.
        </p>
        <OperatorOpenCaseForm />
      </GlassPanel>

      {loadFailed ? (
        <GlassPanel className="p-6 text-sm text-orange-100" role="alert">
          Cases could not be loaded. Nothing was changed. Reload to try again.
        </GlassPanel>
      ) : cases.length === 0 ? (
        <GlassPanel className="p-6 text-sm text-muted">
          No Proof Sprint cases yet. Open one above after a family has saved a scan to an athlete record.
        </GlassPanel>
      ) : null}

      <div className="space-y-5">
        {await Promise.all(
          cases.map(async (entry) => {
            const { state } = entry;
            const name = nameFor(entry.athleteId);
            const commercial = isCommercialCase(state);
            const payment = casePaymentSummary(state);
            const serviceStatus = deriveServiceStatus(state);
            const refunded = entry.lifecycle === "refunded";
            const delivered = entry.lifecycle === "delivered";
            const overdue = Boolean(state.dueAt && !state.deliveredAt && now > new Date(state.dueAt));
            const pending = DELIVERABLE_KEYS.filter((key) => !isManuallyChecked(state.approvals[key]))
              .filter((key) => key !== "review" || state.reviewScheduling.status === "completed")
              .map((key) => ({ key, label: DELIVERABLE_LABEL[key] }));
            const facts = await loadCaseEvidence({
              athleteId: entry.athleteId,
              recruitingSessionId: state.recruitingSessionId,
            });
            const plan = buildCasePlan(facts);
            const summary = buildParentSummaryModel({
              athleteDisplayName: name,
              state,
              planTasks: plan.tasks,
              missingProof: facts.proofGaps.map((gap) => gap.whatIsMissing),
            });
            const voidedIds = new Set(payment.voidedEntryIds);
            return (
              <div
                key={entry.packageId}
                data-athlete-id={entry.athleteId}
                data-lifecycle={entry.lifecycle}
                data-service-status={serviceStatus}
                data-payment-status={payment.status}
                data-access-path={state.accessPath}
                data-due-at={state.dueAt ?? ""}
              >
                <GlassPanel className="space-y-4 p-5">
                  <div>
                    <p className="font-display text-xl text-white">{name}</p>
                    <p className="text-sm text-muted">
                      {accessPathLabel(state)} · {SERVICE_STATUS_LABEL[serviceStatus]} · {PAYMENT_LABEL[payment.status]}
                      {commercial ? ` · ${formatCents(payment.netCents)} of ${formatCents(state.priceCents)}` : ""}
                    </p>
                    {overdue ? (
                      <p role="status" className="text-sm text-red-200">
                        Past the 72-hour due time.
                      </p>
                    ) : null}
                  </div>
                  <ServiceStatusRail status={serviceStatus} />
                  <dl className="grid gap-2 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-muted">Eligibility</dt>
                      <dd>
                        {state.eligibility
                          ? `${state.eligibility.basis === "guardian_for_youth" ? "Guardian confirmed for a minor" : "Adult athlete"} · ${when(state.eligibility.confirmedAt)} · ${
                              hasCheckedAge(state)
                                ? `age ${state.eligibility.ageBand === "ages_13_17" ? "13 to 17" : "18 or older"} checked in person`
                                : "age check not recorded"
                            }`
                          : "Not confirmed"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">Intake complete</dt>
                      <dd>{when(state.intakeCompletedAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Consent complete</dt>
                      <dd>{when(state.consentCompletedAt)}</dd>
                    </div>
                    {commercial ? (
                      <div>
                        <dt className="text-muted">Appointment</dt>
                        <dd>
                          {state.appointment
                            ? `${when(state.appointment.scheduledFor)} · ${state.appointment.locationLabel}`
                            : "Not reserved"}
                          {state.appointmentHistory.length
                            ? ` (moved ${state.appointmentHistory.length}×)`
                            : ""}
                        </dd>
                      </div>
                    ) : null}
                    <div>
                      <dt className="text-muted">Accepted into capacity</dt>
                      <dd>{when(state.operatorAcceptedAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">72-hour clock</dt>
                      <dd>
                        {state.clockStartedAt
                          ? `Started ${when(state.clockStartedAt)} · due ${when(state.dueAt)}`
                          : "Not started"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">20-minute review</dt>
                      <dd>
                        {state.reviewScheduling.status.replaceAll("_", " ")}
                        {state.reviewScheduling.reviewAt ? ` · ${when(state.reviewScheduling.reviewAt)}` : ""}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">Delivered</dt>
                      <dd>{when(state.deliveredAt)}</dd>
                    </div>
                  </dl>
                  {!state.clockStartedAt && !delivered && !refunded ? (
                    <p className="text-xs text-muted">{clockTriggerCopy(state)}</p>
                  ) : null}

                  {!hasCheckedAge(state) && !delivered && !refunded ? (
                    <section className="space-y-2 rounded-sm border border-white/10 p-4">
                      <h3 className="font-display text-lg text-white">
                        {state.eligibility ? "1. Record the in-person age check" : "1. Confirm eligibility and consent"}
                      </h3>
                      <OperatorEligibilityForm
                        athleteId={entry.athleteId}
                        youthHint
                        ageCheckOnly={Boolean(state.eligibility)}
                      />
                    </section>
                  ) : null}

                  {commercial && !delivered && !refunded ? (
                    <section className="space-y-2 rounded-sm border border-white/10 p-4">
                      <h3 className="font-display text-lg text-white">2. Service appointment</h3>
                      <OperatorAppointmentForm
                        athleteId={entry.athleteId}
                        hasAppointment={Boolean(state.appointment)}
                      />
                    </section>
                  ) : null}

                  {commercial ? (
                    <section className="space-y-3 rounded-sm border border-white/10 p-4" data-case-ledger>
                      <h3 className="font-display text-lg text-white">3. In-person payment</h3>
                      {state.payments.length ? (
                        <ul className="space-y-2 text-sm">
                          {state.payments.map((item) => (
                            <li
                              key={item.id}
                              className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-2"
                              data-ledger-entry={item.kind}
                              data-voided={voidedIds.has(item.id) ? "true" : "false"}
                            >
                              <span className={voidedIds.has(item.id) ? "text-muted line-through" : "text-white/90"}>
                                {item.kind === "void"
                                  ? `Correction: voided an earlier entry · ${item.note ?? ""}`
                                  : `${item.kind === "refund" ? "Refund" : "Payment"} ${formatCents(item.amountCents)} · ${item.collectedOn} · ${item.method ? OFFLINE_PAYMENT_METHOD_LABEL[item.method] : ""} · ref ${item.reference}`}
                                <span className="block text-xs text-muted">Recorded {when(item.recordedAt)}</span>
                              </span>
                              {item.kind !== "void" && !voidedIds.has(item.id) ? (
                                <OperatorVoidEntryForm
                                  athleteId={entry.athleteId}
                                  entryId={item.id}
                                  expectedUpdatedAt={entry.updatedAt}
                                />
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-muted">No payment recorded.</p>
                      )}
                      {!state.eligibility && !refunded ? (
                        <p className="text-sm text-muted">Confirm eligibility before recording payment.</p>
                      ) : null}
                      {state.eligibility && !refunded && payment.balanceDueCents > 0 ? (
                        <OperatorOfflinePaymentForm
                          athleteId={entry.athleteId}
                          expectedUpdatedAt={entry.updatedAt}
                          balanceDueLabel={formatCents(payment.balanceDueCents)}
                        />
                      ) : null}
                      {payment.netCents > 0 ? (
                        <details className="text-sm">
                          <summary className="cursor-pointer text-xs text-gold">Record a refund</summary>
                          <div className="mt-3">
                            <OperatorRefundForm athleteId={entry.athleteId} expectedUpdatedAt={entry.updatedAt} />
                          </div>
                        </details>
                      ) : null}
                    </section>
                  ) : (
                    <p className="text-sm text-muted">
                      Complimentary team case{state.accessNote ? ` · ${state.accessNote}` : ""}. No payment is
                      collected, and this case cannot be converted to a paid one.
                    </p>
                  )}

                  {canOperatorAccept(state) ? (
                    <section className="space-y-2 rounded-sm border border-white/10 p-4">
                      <h3 className="font-display text-lg text-white">4. Accept into capacity</h3>
                      <OperatorAcceptButton athleteId={entry.athleteId} commercial={commercial} />
                    </section>
                  ) : null}

                  <details className="rounded-sm border border-white/10 p-3 text-sm">
                    <summary className="cursor-pointer font-hud text-xs uppercase tracking-wider text-gold">
                      Inspect saved records, plan, checklist, and parent summary
                    </summary>
                    <div className="mt-3 space-y-3 text-white/90">
                      <section>
                        <h3 className="font-display text-lg text-white">Saved records</h3>
                        {facts.unavailable ? (
                          <p className="text-orange-100">Saved records could not be read. Reload to retry.</p>
                        ) : (
                          <p>
                            {facts.sessionId ? "Saved Recruiting Board attached" : "No saved Recruiting Board"} ·{" "}
                            {facts.targetCount} FitMap target{facts.targetCount === 1 ? "" : "s"},{" "}
                            {facts.verifiedTargetCount} verified · {facts.graphObservationCount} Athlete Graph
                            measurement{facts.graphObservationCount === 1 ? "" : "s"}
                          </p>
                        )}
                      </section>
                      <section>
                        <h3 className="font-display text-lg text-white">FitMap</h3>
                        <p>
                          {summary.fitmapManuallyChecked ? "Manually checked." : "Draft until approved."}{" "}
                          {summary.shortlistRationale}
                        </p>
                        {state.approvals.fitmap.evidence ? (
                          <p className="text-xs text-muted">
                            Evidence: {state.approvals.fitmap.evidence.sourceLabel} · observed{" "}
                            {state.approvals.fitmap.evidence.observedAt}. {state.approvals.fitmap.evidence.statement}
                          </p>
                        ) : null}
                      </section>
                      <section>
                        <h3 className="font-display text-lg text-white">14-day plan</h3>
                        <p className="text-xs text-muted" data-plan-basis>{plan.basis}</p>
                        <ul className="list-disc space-y-1 pl-5">
                          {plan.tasks.map((task) => (
                            <li key={task.id}>
                              Day {task.day}: {task.title}
                            </li>
                          ))}
                        </ul>
                      </section>
                      <section>
                        <h3 className="font-display text-lg text-white">Checklist</h3>
                        <ul className="list-disc space-y-1 pl-5">
                          {plan.tasks.map((task) => (
                            <li key={`check-${task.id}`}>
                              {task.title}: {state.taskCompletion[task.id] ? "Complete" : "Open"}
                            </li>
                          ))}
                        </ul>
                      </section>
                      <section>
                        <h3 className="font-display text-lg text-white">Parent summary</h3>
                        <p>{summary.situation}</p>
                        {summary.generatedDraftNotice ? (
                          <p className="text-orange-100">{summary.generatedDraftNotice}</p>
                        ) : null}
                      </section>
                    </div>
                  </details>

                  {state.clockStartedAt && !delivered && !refunded ? (
                    <section className="space-y-3 rounded-sm border border-white/10 p-4">
                      <h3 className="font-display text-lg text-white">5. Six deliverables</h3>
                      <div className="flex flex-wrap gap-2">
                        {DELIVERABLE_KEYS.map((key) => (
                          <span
                            key={key}
                            data-deliverable={key}
                            data-approved={isManuallyChecked(state.approvals[key]) ? "true" : "false"}
                            className={
                              isManuallyChecked(state.approvals[key])
                                ? "rounded-sm border border-emerald-500/30 px-3 py-2 text-xs text-emerald-200"
                                : "rounded-sm border border-white/15 px-3 py-2 text-xs text-muted"
                            }
                          >
                            {DELIVERABLE_LABEL[key]} ·{" "}
                            {isManuallyChecked(state.approvals[key])
                              ? (state.approvals[key].evidence?.sourceLabel ?? "evidence recorded")
                              : "open"}
                          </span>
                        ))}
                      </div>
                      {pending.length ? (
                        <OperatorEvidenceApprovalForm athleteId={entry.athleteId} options={pending} />
                      ) : null}
                    </section>
                  ) : null}

                  {state.operatorAcceptedAt && !delivered && !refunded ? (
                    <section className="space-y-3 rounded-sm border border-white/10 p-4">
                      <h3 className="font-display text-lg text-white">6. 20-minute review</h3>
                      {state.reviewScheduling.status === "completed" ? (
                        <p className="text-sm text-white/90">
                          Held {when(state.reviewScheduling.completedAt)}. {state.reviewScheduling.completionNotes}
                        </p>
                      ) : (
                        <OperatorScheduleForm athleteId={entry.athleteId} />
                      )}
                      {state.reviewScheduling.status === "scheduled" && state.clockStartedAt ? (
                        <OperatorReviewCompletedForm athleteId={entry.athleteId} />
                      ) : null}
                    </section>
                  ) : null}

                  {entry.lifecycle === "ready" ? (
                    <section className="space-y-2 rounded-sm border border-white/10 p-4">
                      <h3 className="font-display text-lg text-white">7. Close the case</h3>
                      <OperatorDeliverButton athleteId={entry.athleteId} />
                    </section>
                  ) : null}
                </GlassPanel>
              </div>
            );
          }),
        )}
      </div>
    </div>
  );
}

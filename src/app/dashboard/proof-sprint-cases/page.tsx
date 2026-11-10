import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { requireOperatorCredentialPage } from "@/lib/dev/require-operator-ui";
import { getOwnershipStore } from "@/lib/auth";
import { listProofSprintCases } from "@/lib/launch-fulfillment/store";
import { COMPLIMENTARY_TEAM_ACCESS, PROOF_SPRINT } from "@/lib/launch";
import {
  DELIVERABLE_KEYS,
  deriveServiceStatus,
  isManuallyChecked,
  SERVICE_STATUS_LABEL,
} from "@/lib/launch-fulfillment/lifecycle";
import { buildFourteenDayPlan } from "@/lib/launch-fulfillment/plan";
import { buildParentSummaryModel } from "@/lib/launch-fulfillment/parent-summary";
import { endOperatorSessionAction } from "@/app/actions/operator-unlock-actions";
import { ServiceStatusRail } from "@/components/launch/ServiceStatusRail";
import {
  OperatorAcceptButton,
  OperatorDeliverButton,
  OperatorEvidenceApprovalForm,
  OperatorScheduleForm,
} from "@/components/launch/ProofSprintControls";

export const dynamic = "force-dynamic";

const DELIVERABLE_LABEL: Record<(typeof DELIVERABLE_KEYS)[number], string> = {
  athleteGraph: "Athlete Graph",
  fitmap: "FitMap",
  plan: "14-day plan",
  checklist: "Checklist",
  parentSummary: "Parent summary",
  review: "20-minute review",
};

export default async function ProofSprintCasesPage() {
  await requireOperatorCredentialPage();
  let cases: Awaited<ReturnType<typeof listProofSprintCases>> = [];
  try {
    cases = await listProofSprintCases();
  } catch {
    cases = [];
  }
  const store = getOwnershipStore();

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">Operator</p>
        <h1 className="font-display text-3xl text-white">{PROOF_SPRINT.name} cases</h1>
        <p className="max-w-3xl text-sm text-muted">
          {COMPLIMENTARY_TEAM_ACCESS.clockTrigger} Drafts stay drafts until you approve them.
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

      {cases.length === 0 ? (
        <GlassPanel className="p-6 text-sm text-muted">
          No Proof Sprint cases yet. Cases appear after an eligible scan is saved to an athlete
          record.
        </GlassPanel>
      ) : null}

      <div className="space-y-5">
        {await Promise.all(
          cases.map(async (entry) => {
            const athlete = await store.findAthleteById(entry.athleteId);
            const serviceStatus = deriveServiceStatus(entry.state);
            const pending = DELIVERABLE_KEYS.filter(
              (key) => !isManuallyChecked(entry.state.approvals[key]),
            ).map((key) => ({ key, label: DELIVERABLE_LABEL[key] }));
            const plan = buildFourteenDayPlan([]);
            const summary = buildParentSummaryModel({
              athleteDisplayName: athlete?.displayName ?? "Athlete",
              state: entry.state,
              planTasks: plan,
            });
            return (
              <div
                key={entry.packageId}
                data-athlete-id={entry.athleteId}
                data-lifecycle={entry.lifecycle}
                data-service-status={serviceStatus}
                data-due-at={entry.state.dueAt ?? ""}
              >
              <GlassPanel className="space-y-4 p-5">
                <div>
                  <p className="font-display text-xl text-white">
                    {athlete?.displayName ?? "Athlete"}
                  </p>
                  <p className="text-sm text-muted">
                    {SERVICE_STATUS_LABEL[serviceStatus]} · {entry.paymentStatus} · payment not required
                  </p>
                </div>
                <ServiceStatusRail status={serviceStatus} />
                <dl className="grid gap-2 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-muted">Intake complete</dt>
                    <dd>{entry.state.intakeCompletedAt ? "Yes" : "No"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Consent complete</dt>
                    <dd>{entry.state.consentCompletedAt ? "Yes" : "No"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Accepted</dt>
                    <dd>{entry.state.operatorAcceptedAt ?? "Not yet"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Due</dt>
                    <dd>{entry.state.dueAt ?? "Clock not started"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Review scheduling</dt>
                    <dd>{entry.state.reviewScheduling.status.replaceAll("_", " ")}</dd>
                  </div>
                </dl>
                <details className="rounded-sm border border-white/10 p-3 text-sm">
                  <summary className="cursor-pointer font-hud text-xs uppercase tracking-wider text-gold">
                    Inspect FitMap, plan, checklist, and parent summary
                  </summary>
                  <div className="mt-3 space-y-3 text-white/90">
                    <section>
                      <h3 className="font-display text-lg text-white">FitMap</h3>
                      <p>
                        {summary.fitmapManuallyChecked
                          ? "Manually checked."
                          : "Draft until approved."}{" "}
                        {summary.shortlistRationale}
                      {entry.state.approvals.fitmap.evidence ? (
                        <p className="text-xs text-muted">
                          Evidence: {entry.state.approvals.fitmap.evidence.sourceLabel} · observed{" "}
                          {entry.state.approvals.fitmap.evidence.observedAt}.{" "}
                          {entry.state.approvals.fitmap.evidence.statement}
                        </p>
                      ) : null}
                      </p>
                      {entry.state.recruitingSessionId ? (
                        <p className="text-xs text-muted">
                          Saved recruiting session is attached to this case.
                        </p>
                      ) : (
                        <p className="text-xs text-muted">No recruiting session id on this case.</p>
                      )}
                    </section>
                    <section>
                      <h3 className="font-display text-lg text-white">14-day plan</h3>
                      <ul className="list-disc space-y-1 pl-5">
                        {plan.map((task) => (
                          <li key={task.id}>
                            Day {task.day}: {task.title}
                          </li>
                        ))}
                      </ul>
                    </section>
                    <section>
                      <h3 className="font-display text-lg text-white">Checklist</h3>
                      <ul className="list-disc space-y-1 pl-5">
                        {plan.map((task) => (
                          <li key={`check-${task.id}`}>
                            {task.title}:{" "}
                            {entry.state.taskCompletion[task.id] ? "Complete" : "Open"}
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
                {entry.lifecycle === "awaiting_acceptance" ? (
                  <OperatorAcceptButton athleteId={entry.athleteId} />
                ) : null}
                {entry.lifecycle === "in_review" || entry.lifecycle === "ready" ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {DELIVERABLE_KEYS.filter((key) =>
                        isManuallyChecked(entry.state.approvals[key]),
                      ).map((key) => (
                        <span
                          key={key}
                          className="rounded-sm border border-emerald-500/30 px-3 py-2 text-xs text-emerald-200"
                        >
                          {DELIVERABLE_LABEL[key]} approved ·{" "}
                          {entry.state.approvals[key].evidence?.sourceLabel ?? "evidence recorded"}
                        </span>
                      ))}
                    </div>
                    {entry.lifecycle === "in_review" ? (
                      <OperatorEvidenceApprovalForm athleteId={entry.athleteId} options={pending} />
                    ) : null}
                  </div>
                ) : null}
                {entry.lifecycle === "ready" ? (
                  <OperatorDeliverButton athleteId={entry.athleteId} />
                ) : null}
                {entry.state.operatorAcceptedAt && entry.lifecycle !== "delivered" ? (
                  <OperatorScheduleForm athleteId={entry.athleteId} />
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

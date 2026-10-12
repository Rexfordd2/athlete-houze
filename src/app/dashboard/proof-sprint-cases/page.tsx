import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { requireOperatorCredentialPage } from "@/lib/dev/require-operator-ui";
import { getOwnershipStore } from "@/lib/auth";
import { listProofSprintCases } from "@/lib/launch-fulfillment/store";
import { PROOF_SPRINT } from "@/lib/launch";
import { DELIVERABLE_KEYS, isManuallyChecked } from "@/lib/launch-fulfillment/lifecycle";
import { buildFourteenDayPlan } from "@/lib/launch-fulfillment/plan";
import { buildParentSummaryModel } from "@/lib/launch-fulfillment/parent-summary";
import { endOperatorSessionAction } from "@/app/actions/operator-unlock-actions";
import {
  OperatorAcceptButton,
  OperatorCreatePaidCaseForm,
  OperatorRecordOfflinePaymentForm,
  OperatorAcceptPaidCaseButton,
  OperatorApproveButton,
  OperatorDeliverButton,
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
          Paid cases require a verified in-person receipt and current consent before acceptance. Approved first-team cases stay complimentary. Drafts remain drafts until approved.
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

      <OperatorCreatePaidCaseForm />

      {cases.length === 0 ? (
        <GlassPanel className="p-6 text-sm text-muted">
          No Proof Sprint cases yet. An authorized operator can open a paid case for an
          eligible athlete above. Free scans do not automatically create paid or complimentary cases.
        </GlassPanel>
      ) : null}

      <div className="space-y-5">
        {await Promise.all(
          cases.map(async (entry) => {
            const athlete = await store.findAthleteById(entry.athleteId);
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
                data-due-at={entry.state.dueAt ?? ""}
              >
              <GlassPanel className="space-y-4 p-5">
                <div>
                  <p className="font-display text-xl text-white">
                    {athlete?.displayName ?? "Athlete"}
                  </p>
                  <p className="text-sm text-muted">
                    {entry.lifecycle.replaceAll("_", " ")} · {entry.paymentStatus} · {entry.paymentStatus === "comped" ? "complimentary case" : "in-person payment tracking"}
                  </p>
                </div>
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
                {entry.state.accessPath === "commercial_reservation" && entry.paymentStatus === "not_collected" ? (
                  <OperatorRecordOfflinePaymentForm athleteId={entry.athleteId} />
                ) : null}
                {(entry.lifecycle === "intake_incomplete" || entry.lifecycle === "awaiting_acceptance") && entry.state.accessPath === "commercial_reservation" && entry.paymentStatus === "paid_offline" ? (
                  <OperatorAcceptPaidCaseButton athleteId={entry.athleteId} />
                ) : null}
                {entry.lifecycle === "awaiting_acceptance" && entry.state.accessPath === "complimentary_team" && entry.paymentStatus === "comped" ? (
                  <OperatorAcceptButton athleteId={entry.athleteId} />
                ) : null}
                {entry.lifecycle === "in_review" || entry.lifecycle === "ready" ? (
                  <div className="flex flex-wrap gap-2">
                    {DELIVERABLE_KEYS.map((key) =>
                      isManuallyChecked(entry.state.approvals[key]) ? (
                        <span key={key} className="rounded-sm border border-emerald-500/30 px-3 py-2 text-xs text-emerald-200">
                          {DELIVERABLE_LABEL[key]} approved
                        </span>
                      ) : (
                        <OperatorApproveButton
                          key={key}
                          athleteId={entry.athleteId}
                          deliverable={key}
                          label={DELIVERABLE_LABEL[key]}
                        />
                      ),
                    )}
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

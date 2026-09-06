import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { requireOperatorUiPage } from "@/lib/dev/require-operator-ui";
import { getOwnershipStore } from "@/lib/auth";
import { listProofSprintCases } from "@/lib/launch-fulfillment/store";
import { COMPLIMENTARY_TEAM_ACCESS, PROOF_SPRINT } from "@/lib/launch";
import { DELIVERABLE_KEYS, isManuallyChecked } from "@/lib/launch-fulfillment/lifecycle";
import {
  OperatorAcceptButton,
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

export default async function ProofSprintCasesPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  await requireOperatorUiPage(await searchParams);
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
        <Link href="/dashboard" className="font-hud text-xs uppercase tracking-wider text-muted hover:text-gold">
          ← Dashboard
        </Link>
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
            return (
              <GlassPanel key={entry.packageId} className="space-y-4 p-5">
                <div>
                  <p className="font-display text-xl text-white">
                    {athlete?.displayName ?? "Athlete"}
                  </p>
                  <p className="text-sm text-muted">
                    {entry.lifecycle.replaceAll("_", " ")} · {entry.paymentStatus} · payment not required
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
                {entry.lifecycle === "awaiting_acceptance" ? (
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
            );
          }),
        )}
      </div>
    </div>
  );
}

import { GlassPanel } from "@/components/ui/GlassPanel";
import { ReviewBadge } from "@/components/dashboard/ReviewBadge";
import type { AutopilotPlanOutput } from "@/lib/autopilot/schemas";
import {
  formatPlanHistoryCell,
  formatPlanHistoryDate,
  formatPlanHistorySnippet,
} from "@/lib/athlete-graph/plan-history-display";

interface PlanHistoryRow {
  id: string;
  planDate: Date;
  plan: AutopilotPlanOutput;
  approvalStatus: string;
  humanReviewRequired: boolean;
}

interface AutopilotPlanHistoryProps {
  plans: PlanHistoryRow[];
}

export function AutopilotPlanHistory({ plans }: AutopilotPlanHistoryProps) {
  const safePlans = Array.isArray(plans) ? plans : [];
  const pastPlans = safePlans.filter((p) => {
    if (!(p.planDate instanceof Date) || Number.isNaN(p.planDate.getTime())) {
      return false;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return p.planDate.getTime() < today.getTime();
  });

  const rows = pastPlans.length > 0 ? pastPlans : safePlans.slice(1);

  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Autopilot Plan History
      </p>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No previous plans yet.</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 font-hud text-[10px] uppercase tracking-wider text-muted">
                <th className="pb-2 pr-4">Date</th>
                <th className="pb-2 pr-4">Focus</th>
                <th className="pb-2 pr-4">Training</th>
                <th className="pb-2 pr-4">Content</th>
                <th className="pb-2 pr-4">Recruiting</th>
                <th className="pb-2 pr-4">Unlock</th>
                <th className="pb-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-white/5">
                  <td className="py-3 pr-4 text-muted">
                    {formatPlanHistoryDate(row.planDate)}
                  </td>
                  <td className="py-3 pr-4 text-white/90">
                    {formatPlanHistoryCell(row.plan?.focus)}
                  </td>
                  <td className="py-3 pr-4 text-white/80">
                    {formatPlanHistoryCell(row.plan?.trainingMission?.whatToTrain)}
                  </td>
                  <td className="py-3 pr-4 text-white/80">
                    {formatPlanHistoryCell(row.plan?.contentMission?.whatToCapture)}
                  </td>
                  <td className="py-3 pr-4 text-white/80">
                    {formatPlanHistorySnippet(
                      row.plan?.recruitingMission?.messageDraft,
                      48,
                    )}
                  </td>
                  <td className="py-3 pr-4 text-white/80">
                    {formatPlanHistorySnippet(
                      row.plan?.opportunityMission?.currentUnlockCondition,
                      40,
                    )}
                  </td>
                  <td className="py-3">
                    <ReviewBadge
                      approvalStatus={row.approvalStatus}
                      humanReviewRequired={row.humanReviewRequired}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </GlassPanel>
  );
}

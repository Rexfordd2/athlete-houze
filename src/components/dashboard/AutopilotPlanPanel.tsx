import { GlassPanel } from "@/components/ui/GlassPanel";
import { ReviewBadge } from "@/components/dashboard/ReviewBadge";
import type { AutopilotPlanOutput } from "@/lib/autopilot/schemas";
import { planGuidanceLabel } from "@/lib/autopilot/honest-plan";

interface AutopilotPlanPanelProps {
  plan?: AutopilotPlanOutput | null;
}

export function AutopilotPlanPanel({ plan }: AutopilotPlanPanelProps) {
  if (!plan) {
    return (
      <GlassPanel>
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Today&apos;s Autopilot Plan
        </p>
        <p className="mt-3 text-sm text-muted">
          No plan for today yet. Generate one to see training, content, and
          recruiting missions.
        </p>
      </GlassPanel>
    );
  }

  return (
    <GlassPanel accentColor="#10b981">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-emerald">
          Today&apos;s Autopilot Plan
        </p>
        <div className="flex items-center gap-2">
          <span className="font-hud text-xs uppercase text-gold">{plan.focus}</span>
          <ReviewBadge
            approvalStatus={plan.approvalStatus}
            humanReviewRequired={plan.humanReviewRequired}
          />
        </div>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <section>
          <p className="font-hud text-xs uppercase text-gold">Training</p>
          <p className="mt-1 text-sm text-white/90">{plan.trainingMission.whatToTrain}</p>
          <p className="mt-1 text-xs text-muted">{plan.trainingMission.whyItMatters}</p>
          <p className="mt-1 text-xs text-muted">{plan.trainingMission.howToTrainIt}</p>
        </section>
        <section>
          <p className="font-hud text-xs uppercase text-gold">Content</p>
          <p className="mt-1 text-sm text-white/90">{plan.contentMission.whatToCapture}</p>
          <p className="mt-1 text-xs text-muted">Hook: {plan.contentMission.hook}</p>
          <p className="mt-1 text-xs text-muted">{plan.contentMission.caption}</p>
        </section>
        <section>
          <p className="font-hud text-xs uppercase text-gold">Recruiting</p>
          <p className="mt-1 text-sm text-white/90">{plan.recruitingMission.messageDraft}</p>
          <p className="mt-1 text-xs text-muted">{plan.recruitingMission.schoolFitReason}</p>
        </section>
        <section>
          <p className="font-hud text-xs uppercase text-gold">Sponsor / Alumni</p>
          <p className="mt-1 text-sm text-white/90">
            {plan.opportunityMission.currentUnlockCondition}
          </p>
          <p className="mt-1 text-xs text-muted">{plan.opportunityMission.nextStep}</p>
        </section>
        <section className="md:col-span-2">
          <p className="font-hud text-xs uppercase text-gold">Parent Summary</p>
          <p className="mt-1 text-sm text-white/90">{plan.parentSummary}</p>
        </section>
      </div>
      <p className="mt-4 text-xs text-muted">
        {planGuidanceLabel(plan).label} · Generated{" "}
        {new Date(plan.generatedAt).toLocaleString()}
        {plan.reviewReason ? ` · Review: ${plan.reviewReason}` : null}
      </p>
    </GlassPanel>
  );
}

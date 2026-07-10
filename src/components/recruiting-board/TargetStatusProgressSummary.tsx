import { GlassPanel } from "@/components/ui/GlassPanel";
import type { TargetStatusProgress } from "@/lib/recruiting-board/target-status";

interface TargetStatusProgressSummaryProps {
  progress: TargetStatusProgress;
}

export function TargetStatusProgressSummary({ progress }: TargetStatusProgressSummaryProps) {
  const items = [
    {
      label: "Source verified",
      hint: "Board status after you confirm a link",
      value: progress.verified,
    },
    {
      label: "Message ready",
      hint: "Drafts marked ready to send",
      value: progress.draftReady,
    },
    {
      label: "You reached out",
      hint: "Schools you contacted yourself",
      value: progress.contactedManually,
    },
    {
      label: "Follow-up needed",
      hint: "Waiting on your next step",
      value: progress.followUpNeeded,
    },
    {
      label: "Coach should review",
      hint: "Flagged for a second look",
      value: progress.needsReview,
    },
  ];

  return (
    <GlassPanel className="space-y-3">
      <div>
        <h2 className="font-display text-lg text-white">Your progress</h2>
        <p className="mt-1 text-sm text-muted">
          Workflow statuses you set per school. Link confirmation is tracked separately above.
          You send every message outside Athlete Houze.
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
        {items.map((item) => (
          <div key={item.label} className="rounded-sm border border-white/10 bg-black/20 p-2.5 sm:p-3">
            <dt className="text-[11px] leading-snug text-muted sm:text-xs">{item.label}</dt>
            <dd className="mt-0.5 text-[10px] leading-snug text-muted/80">{item.hint}</dd>
            <dd className="mt-1 font-display text-xl text-white" aria-label={`${item.label}: ${item.value} of ${progress.total}`}>
              {item.value}
              <span className="ml-1 text-sm text-muted">/ {progress.total}</span>
            </dd>
          </div>
        ))}
      </dl>
    </GlassPanel>
  );
}

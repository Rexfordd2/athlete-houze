import { GlassPanel } from "@/components/ui/GlassPanel";
import type { SchoolPipelineSummary } from "@/lib/recruiting-board/pipeline-stages";
import { cn } from "@/lib/cn";

interface SchoolPipelineStripProps {
  pipeline: SchoolPipelineSummary;
  compact?: boolean;
}

export function SchoolPipelineStrip({
  pipeline,
  compact = false,
}: SchoolPipelineStripProps) {
  return (
    <GlassPanel
      className="space-y-3"
      data-school-pipeline="true"
      aria-labelledby="school-pipeline-strip-heading"
    >
      <div>
        <h2
          id="school-pipeline-strip-heading"
          className="font-display text-lg text-white"
        >
          School pipeline
        </h2>
        {!compact ? (
          <p className="mt-1 text-sm text-muted">{pipeline.honestyNote}</p>
        ) : null}
      </div>
      <ul
        className={cn(
          "grid gap-2",
          compact ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2 sm:grid-cols-4",
        )}
        aria-label="School pipeline stage counts"
      >
        {pipeline.lanes.map((lane) => (
          <li
            key={lane.stage}
            className={cn(
              "rounded-sm border border-white/10 bg-black/20 p-2.5",
              lane.count > 0 && "border-gold/20",
            )}
          >
            <p className="text-[11px] leading-snug text-muted">{lane.label}</p>
            <p
              className="mt-1 font-display text-xl text-white"
              aria-label={`${lane.label}: ${lane.count} of ${pipeline.total}`}
            >
              {lane.count}
              <span className="ml-1 text-sm text-muted">/ {pipeline.total}</span>
            </p>
          </li>
        ))}
      </ul>
    </GlassPanel>
  );
}

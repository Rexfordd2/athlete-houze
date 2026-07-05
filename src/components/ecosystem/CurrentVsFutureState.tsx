import { GlassPanel } from "@/components/ui/GlassPanel";
import { cn } from "@/lib/cn";
import { TIMELINE_BUCKETS } from "@/lib/ecosystem";
import type { TimelineBucketId } from "@/lib/ecosystem";
import { MockupNotice } from "./MockupNotice";

const BUCKET_STYLES: Record<TimelineBucketId, string> = {
  now: "border-emerald/30",
  "near-term": "border-gold/30",
  "future-state": "border-electric/30",
};

const BUCKET_HEADER: Record<TimelineBucketId, string> = {
  now: "text-emerald",
  "near-term": "text-gold-light",
  "future-state": "text-electric",
};

export function CurrentVsFutureState() {
  return (
    <div className="space-y-6">
      <MockupNotice variant="compact" />
      <p className="max-w-3xl text-sm leading-relaxed text-muted">
        What exists now vs what is on the roadmap. This mockup itself is listed
        under Now / MVP as a presentation tool — not a live product workflow.
      </p>

      <div className="grid gap-6 md:grid-cols-3">
        {TIMELINE_BUCKETS.map((bucket) => (
          <GlassPanel
            key={bucket.id}
            className={cn("space-y-4 !p-5", BUCKET_STYLES[bucket.id])}
          >
            <h3
              className={cn(
                "font-display text-lg tracking-wide",
                BUCKET_HEADER[bucket.id],
              )}
            >
              {bucket.label}
            </h3>
            <ul className="space-y-2">
              {bucket.items.map((item) => (
                <li key={item} className="flex gap-2 text-sm text-muted">
                  <span className="text-white/40">·</span>
                  {item}
                </li>
              ))}
            </ul>
          </GlassPanel>
        ))}
      </div>
    </div>
  );
}

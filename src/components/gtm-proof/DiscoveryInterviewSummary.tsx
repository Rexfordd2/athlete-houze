import type {
  ContactSegmentSummary,
  SafeDiscoveryInterview,
} from "@/lib/gtm-proof/types";
import { GlassPanel } from "@/components/ui/GlassPanel";

interface DiscoveryInterviewSummaryProps {
  interviews: SafeDiscoveryInterview[];
  contactSummary: ContactSegmentSummary[];
}

export function DiscoveryInterviewSummary({
  interviews,
  contactSummary,
}: DiscoveryInterviewSummaryProps) {
  const completed = interviews.filter((i) => i.status === "completed");

  return (
    <section className="grid gap-4 lg:grid-cols-2">
      <GlassPanel>
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Discovery Interviews
        </p>
        <p className="mt-2 text-sm text-muted">
          {completed.length} completed · {interviews.length} total
        </p>
        <ul className="mt-4 space-y-2">
          {completed.slice(0, 5).map((interview) => (
            <li
              key={interview.id}
              className="rounded border border-white/5 bg-white/5 p-3 text-sm"
            >
              <div className="flex items-center justify-between">
                <span className="font-hud text-xs uppercase text-electric">
                  {interview.segment}
                </span>
                <span className="text-xs text-muted">{interview.interviewDate}</span>
              </div>
              {interview.summary ? (
                <p className="mt-1 text-white">{interview.summary}</p>
              ) : null}
              <div className="mt-2 flex gap-3 text-xs text-muted">
                {interview.painScore != null ? (
                  <span>Pain: {interview.painScore}/5</span>
                ) : null}
                {interview.willingnessToPayScore != null ? (
                  <span>WTP: {interview.willingnessToPayScore}/5</span>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </GlassPanel>

      <GlassPanel>
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Contact Segments
        </p>
        <ul className="mt-4 space-y-2">
          {contactSummary.length === 0 ? (
            <li className="text-sm text-muted">No contacts tracked yet</li>
          ) : (
            contactSummary.map((seg) => (
              <li
                key={seg.segment}
                className="flex items-center justify-between rounded border border-white/5 bg-white/5 p-3 text-sm"
              >
                <span className="font-hud text-xs uppercase text-white">
                  {seg.segment.replace("_", " ")}
                </span>
                <span className="text-muted">
                  {seg.count} total · {seg.qualified} qualified
                </span>
              </li>
            ))
          )}
        </ul>
      </GlassPanel>
    </section>
  );
}

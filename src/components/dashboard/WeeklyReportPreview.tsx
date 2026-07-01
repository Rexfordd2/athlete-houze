import { GlassPanel } from "@/components/ui/GlassPanel";

interface WeeklyReportPreviewProps {
  summary?: string | null;
  generatedAt?: string;
}

export function WeeklyReportPreview({
  summary,
  generatedAt,
}: WeeklyReportPreviewProps) {
  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Parent Weekly Report
      </p>
      {summary ? (
        <>
          <p className="mt-3 text-sm leading-relaxed text-white/90">{summary}</p>
          {generatedAt ? (
            <p className="mt-2 text-xs text-muted">
              Last generated {new Date(generatedAt).toLocaleString()}
            </p>
          ) : null}
        </>
      ) : (
        <p className="mt-3 text-sm text-muted">
          No weekly report yet. Generate one for a parent-facing summary.
        </p>
      )}
    </GlassPanel>
  );
}

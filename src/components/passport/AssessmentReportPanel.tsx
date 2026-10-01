import { GlassPanel } from "@/components/ui/GlassPanel";
import type { AthleteAssessmentReportRow } from "@/db/schema/passport";

interface AssessmentReportPanelProps {
  report: AthleteAssessmentReportRow | null;
}

export function AssessmentReportPanel({ report }: AssessmentReportPanelProps) {
  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Assessment Report
      </p>
      {!report ? (
        <p className="mt-3 text-sm text-muted">
          No assessment report yet. One is written by a reviewer, so nothing
          appears here until that happens.
        </p>
      ) : (
        <div className="mt-4 space-y-3 text-sm text-white/85">
          <p className="font-display text-lg text-white">{report.title}</p>
          <p className="text-muted capitalize">Status: {report.status.replace("_", " ")}</p>
          <p>{report.summary}</p>
          {report.parentSummary ? (
            <div>
              <p className="font-hud text-xs uppercase text-gold">Parent Summary</p>
              <p className="mt-1">{report.parentSummary}</p>
            </div>
          ) : null}
          {report.coachNotes ? (
            <div>
              <p className="font-hud text-xs uppercase text-muted">Coach Notes</p>
              <p className="mt-1">{report.coachNotes}</p>
            </div>
          ) : null}
          <div>
            <p className="font-hud text-xs uppercase text-muted">Growth Priorities</p>
            <ul className="mt-1 list-inside list-disc">
              {(
                (report.growthPlan as { topPriorities?: string[] })?.topPriorities ?? []
              ).map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </GlassPanel>
  );
}

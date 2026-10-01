import { GlassPanel } from "@/components/ui/GlassPanel";
import type { PilotCohortRow } from "@/db/schema/pilot-proof";

interface PilotCohortSummaryProps {
  cohort: PilotCohortRow | null;
  counts: {
    enrolledAthletes: number;
    activeEvents: number;
    foundingPackages: number;
    sponsorReadinessRecords: number;
  };
}

export function PilotCohortSummary({ cohort, counts }: PilotCohortSummaryProps) {
  if (!cohort) {
    return (
      <GlassPanel>
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Pilot Cohort
        </p>
        <p className="mt-2 text-sm text-muted">
          No pilot cohort yet. Use Seed Demo Pilot Proof to initialize the wedge.
        </p>
      </GlassPanel>
    );
  }

  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        {cohort.name}
      </p>
      <p className="mt-1 text-sm text-muted">{cohort.description}</p>
      <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Status" value={cohort.status.replace("_", " ")} />
        <Stat
          label="Enrolled"
          value={`${counts.enrolledAthletes}/${cohort.targetAthleteCount}`}
        />
        <Stat label="Passports" value={String(cohort.completedPassportCount)} />
        <Stat label="Assessments" value={String(cohort.completedAssessmentCount)} />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-4 text-sm">
        <Stat label="Active Events" value={String(counts.activeEvents)} small />
        <Stat label="Packages" value={String(counts.foundingPackages)} small />
        <Stat
          label="Sponsor Ready"
          value={String(counts.sponsorReadinessRecords)}
          small
        />
      </div>
    </GlassPanel>
  );
}

function Stat({
  label,
  value,
  small,
}: {
  label: string;
  value: string;
  small?: boolean;
}) {
  return (
    <div>
      <p className="font-hud text-xs uppercase text-muted">{label}</p>
      <p className={small ? "text-white" : "font-display text-xl text-white"}>
        {value}
      </p>
    </div>
  );
}

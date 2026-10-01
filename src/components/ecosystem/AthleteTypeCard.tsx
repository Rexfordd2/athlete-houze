import { GlassPanel } from "@/components/ui/GlassPanel";
import type { AthleteType } from "@/lib/ecosystem";

interface AthleteTypeCardProps {
  athleteType: AthleteType;
}

export function AthleteTypeCard({ athleteType }: AthleteTypeCardProps) {
  return (
    <GlassPanel className="space-y-6 !p-6 md:!p-8">
      <div>
        <h3 className="font-display text-xl tracking-wide text-white">
          {athleteType.name}
        </h3>
        {athleteType.ageRange && (
          <p className="mt-1 font-hud text-xs tracking-wider text-gold uppercase">
            {athleteType.ageRange}
          </p>
        )}
      </div>

      <div>
        <p className="mb-2 font-hud text-[10px] tracking-[0.2em] text-gold uppercase">
          Primary Problem
        </p>
        <p className="text-sm leading-relaxed text-muted">
          {athleteType.primaryProblem}
        </p>
      </div>

      <div>
        <p className="mb-2 font-hud text-[10px] tracking-[0.2em] text-gold uppercase">
          What Athlete Houze Does
        </p>
        <p className="text-sm leading-relaxed text-white/90">
          {athleteType.houzeRole}
        </p>
      </div>

      <div>
        <p className="mb-2 font-hud text-[10px] tracking-[0.2em] text-gold uppercase">
          Ecosystem Modules Used
        </p>
        <div className="flex flex-wrap gap-2">
          {athleteType.modules.map((mod) => (
            <span
              key={mod}
              className="rounded-sm border border-white/10 bg-white/5 px-2 py-1 text-xs text-muted"
            >
              {mod}
            </span>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 font-hud text-[10px] tracking-[0.2em] text-gold uppercase">
          Example Journey
        </p>
        <ol className="space-y-2">
          {athleteType.journey.map((step, i) => (
            <li key={step} className="flex gap-3 text-sm text-muted">
              <span className="font-hud text-xs text-gold">{i + 1}.</span>
              {step}
            </li>
          ))}
        </ol>
      </div>

      <div>
        <p className="mb-2 font-hud text-[10px] tracking-[0.2em] text-gold uppercase">
          Example Outputs
        </p>
        <ul className="space-y-1">
          {athleteType.outputs.map((output) => (
            <li key={output} className="text-sm text-white/80">
              · {output}
            </li>
          ))}
        </ul>
      </div>

      {(athleteType.stakeholders.parent ||
        athleteType.stakeholders.coach ||
        athleteType.stakeholders.sponsor ||
        athleteType.stakeholders.alumni) && (
        <div>
          <p className="mb-3 font-hud text-[10px] tracking-[0.2em] text-gold uppercase">
            Stakeholder Relevance
          </p>
          <div className="space-y-3">
            {athleteType.stakeholders.parent && (
              <div>
                <p className="font-hud text-xs text-white/90 uppercase">Parent</p>
                <p className="text-sm text-muted">{athleteType.stakeholders.parent}</p>
              </div>
            )}
            {athleteType.stakeholders.coach && (
              <div>
                <p className="font-hud text-xs text-white/90 uppercase">Coach</p>
                <p className="text-sm text-muted">{athleteType.stakeholders.coach}</p>
              </div>
            )}
            {athleteType.stakeholders.sponsor && (
              <div>
                <p className="font-hud text-xs text-white/90 uppercase">Sponsor</p>
                <p className="text-sm text-muted">{athleteType.stakeholders.sponsor}</p>
              </div>
            )}
            {athleteType.stakeholders.alumni && (
              <div>
                <p className="font-hud text-xs text-white/90 uppercase">Alumni</p>
                <p className="text-sm text-muted">{athleteType.stakeholders.alumni}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </GlassPanel>
  );
}

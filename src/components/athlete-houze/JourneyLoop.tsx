import { JOURNEY_STEPS } from "@/lib/athlete-houze";

export function JourneyLoop() {
  return (
    <ol className="space-y-4">
      {JOURNEY_STEPS.map((step, index) => (
        <li
          key={step.id}
          className="rounded-sm border border-white/10 bg-graphite/50 p-4"
        >
          <div className="flex items-baseline gap-3">
            <span className="font-hud text-xs text-gold">{String(index + 1).padStart(2, "0")}</span>
            <h3 className="font-display text-lg text-white">{step.label}</h3>
          </div>
          <p className="mt-2 text-sm text-muted">
            <span className="text-white/80">Athlete:</span> {step.athleteAction}
          </p>
          <p className="mt-1 text-sm text-muted">
            <span className="text-white/80">Athlete Houze:</span> {step.houzeAction}
          </p>
          <p className="mt-2 font-hud text-[10px] uppercase tracking-wider text-electric">
            {step.modules.join(" · ")}
          </p>
        </li>
      ))}
    </ol>
  );
}

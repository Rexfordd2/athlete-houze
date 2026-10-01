import { GlassPanel } from "@/components/ui/GlassPanel";
import { JOURNEY_STEPS } from "@/lib/ecosystem";
import { MockupNotice } from "./MockupNotice";

export function AthleteJourneyMap() {
  return (
    <div className="space-y-6">
      <MockupNotice variant="compact" />
      <p className="max-w-3xl text-sm leading-relaxed text-muted">
        The core growth loop — from training to opportunity-readiness and back
        to improvement. Each step shows what the athlete does, what Athlete
        Houze does, and what gets produced.
      </p>

      <div className="hidden lg:block">
        <div className="flex items-center justify-between gap-1 overflow-x-auto pb-4">
          {JOURNEY_STEPS.map((step, i) => (
            <div key={step.id} className="flex shrink-0 items-center">
              <div className="flex h-8 w-8 items-center justify-center rounded-full border border-gold/40 bg-gold/10 font-hud text-xs text-gold">
                {i + 1}
              </div>
              {i < JOURNEY_STEPS.length - 1 && (
                <div className="mx-1 h-px w-6 bg-gold/30" />
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {JOURNEY_STEPS.map((step, i) => (
          <GlassPanel key={step.id} className="space-y-3 !p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-gold/10 font-hud text-xs text-gold">
                {i + 1}
              </span>
              <h3 className="font-display text-base tracking-wide text-white">
                {step.label}
              </h3>
            </div>
            <div>
              <p className="mb-1 font-hud text-[10px] tracking-[0.2em] text-gold uppercase">
                Athlete
              </p>
              <p className="text-sm text-muted">{step.athleteAction}</p>
            </div>
            <div>
              <p className="mb-1 font-hud text-[10px] tracking-[0.2em] text-gold uppercase">
                Athlete Houze
              </p>
              <p className="text-sm text-white/90">{step.houzeAction}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {step.modules.map((mod) => (
                <span
                  key={mod}
                  className="rounded-sm border border-white/10 px-2 py-0.5 text-[10px] text-muted"
                >
                  {mod}
                </span>
              ))}
            </div>
            <div>
              <p className="mb-1 font-hud text-[10px] tracking-[0.2em] text-gold uppercase">
                Output
              </p>
              <p className="text-sm text-emerald/90">{step.output}</p>
            </div>
          </GlassPanel>
        ))}
      </div>
    </div>
  );
}

import { GlassPanel } from "@/components/ui/GlassPanel";
import { STAKEHOLDERS } from "@/lib/ecosystem";
import { MockupNotice } from "./MockupNotice";

export function StakeholderMap() {
  return (
    <div className="space-y-6">
      <MockupNotice variant="compact" />
      <p className="max-w-3xl text-sm leading-relaxed text-muted">
        How each stakeholder benefits from the Athlete Houze ecosystem — without
        outcome guarantees, only clearer proof and readiness.
      </p>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {STAKEHOLDERS.map((stakeholder) => (
          <GlassPanel key={stakeholder.id} className="space-y-4 !p-5">
            <h3 className="font-display text-lg tracking-wide text-white">
              {stakeholder.role}
            </h3>
            <ul className="space-y-2">
              {stakeholder.benefits.map((benefit) => (
                <li key={benefit} className="flex gap-2 text-sm text-muted">
                  <span className="text-gold">·</span>
                  {benefit}
                </li>
              ))}
            </ul>
          </GlassPanel>
        ))}
      </div>
    </div>
  );
}

import { BuildingIcon } from "@/components/icons/EcosystemIcons";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { cn } from "@/lib/cn";
import type { EcosystemModule, ModuleStatus } from "@/lib/ecosystem";

const STATUS_LABELS: Record<ModuleStatus, string> = {
  mvp: "MVP",
  mockup: "Mockup",
  "future-state": "Future-State",
};

const STATUS_STYLES: Record<ModuleStatus, string> = {
  mvp: "border-emerald/40 bg-emerald/10 text-emerald",
  mockup: "border-gold/40 bg-gold/10 text-gold-light",
  "future-state": "border-electric/40 bg-electric/10 text-electric",
};

interface EcosystemModuleCardProps {
  module: EcosystemModule;
  featured?: boolean;
}

export function EcosystemModuleCard({ module, featured }: EcosystemModuleCardProps) {
  return (
    <GlassPanel
      accentColor={module.accentColor}
      className={cn(
        "flex h-full flex-col space-y-4 !p-5",
        featured && "ring-1 ring-gold/30",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {module.buildingId && (
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm border border-white/10"
              style={{ color: module.accentColor }}
            >
              <BuildingIcon id={module.buildingId} className="h-6 w-6" />
            </div>
          )}
          <div>
            <h3 className="font-display text-base tracking-wide text-white">
              {module.name}
            </h3>
            {module.aliases && module.aliases.length > 0 && (
              <p className="text-xs text-muted">{module.aliases.join(" · ")}</p>
            )}
          </div>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-sm border px-2 py-0.5 font-hud text-[10px] tracking-wider uppercase",
            STATUS_STYLES[module.status],
          )}
        >
          {STATUS_LABELS[module.status]}
        </span>
      </div>

      <p className="text-sm leading-relaxed text-muted">{module.description}</p>

      <div>
        <p className="mb-1 font-hud text-[10px] tracking-[0.2em] text-gold uppercase">
          Who Uses It
        </p>
        <p className="text-xs text-white/80">{module.users.join(" · ")}</p>
      </div>

      <div>
        <p className="mb-2 font-hud text-[10px] tracking-[0.2em] text-gold uppercase">
          Example Use Cases
        </p>
        <ul className="space-y-1">
          {module.useCases.map((useCase) => (
            <li key={useCase} className="text-xs text-muted">
              · {useCase}
            </li>
          ))}
        </ul>
      </div>
    </GlassPanel>
  );
}

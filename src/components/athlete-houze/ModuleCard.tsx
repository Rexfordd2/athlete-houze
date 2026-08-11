import type { EcosystemModule } from "@/lib/athlete-houze/types";
import { StatusBadge } from "./StatusBadge";

interface ModuleCardProps {
  module: EcosystemModule;
}

export function ModuleCard({ module }: ModuleCardProps) {
  const displayName = module.aliases?.length
    ? `${module.name} / ${module.aliases.join(" / ")}`
    : module.name;

  return (
    <article className="rounded-sm border border-white/10 bg-graphite/60 p-4">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-display text-lg text-white">{displayName}</h3>
        <StatusBadge phase={module.status} />
      </div>
      <p className="mt-2 text-sm leading-relaxed text-muted">{module.description}</p>
      <p className="mt-3 font-hud text-[10px] uppercase tracking-wider text-white/50">
        Users: {module.users.join(", ")}
      </p>
    </article>
  );
}

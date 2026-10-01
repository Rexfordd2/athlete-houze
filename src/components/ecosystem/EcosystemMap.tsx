import { ECOSYSTEM_MODULES } from "@/lib/ecosystem";
import { EcosystemModuleCard } from "./EcosystemModuleCard";
import { MockupNotice } from "./MockupNotice";

export function EcosystemMap() {
  const commandCenter = ECOSYSTEM_MODULES.find((m) => m.id === "command-center");
  const otherModules = ECOSYSTEM_MODULES.filter((m) => m.id !== "command-center");

  return (
    <div className="space-y-8">
      <MockupNotice variant="compact" />
      <p className="max-w-3xl text-sm leading-relaxed text-muted">
        The full Athlete Houze brand system — connected modules that form the
        AI Growth Staff layer around the athlete. Status labels show what exists
        now vs what is future-state vision.
      </p>

      {commandCenter && (
        <div className="mx-auto max-w-2xl">
          <EcosystemModuleCard module={commandCenter} featured />
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {otherModules.map((module) => (
          <EcosystemModuleCard key={module.id} module={module} />
        ))}
      </div>
    </div>
  );
}

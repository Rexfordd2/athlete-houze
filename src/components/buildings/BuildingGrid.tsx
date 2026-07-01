"use client";

import { BuildingCard } from "@/components/buildings/BuildingCard";
import { SectionShell } from "@/components/ui/SectionShell";
import { buildings, type Building } from "@/lib/buildings";

interface BuildingGridProps {
  onSelect: (building: Building) => void;
  highlightedId?: string | null;
}

export function BuildingGrid({ onSelect, highlightedId }: BuildingGridProps) {
  return (
    <SectionShell id="districts" label="Campus Areas">
      <div className="mx-auto max-w-7xl">
        <div className="mb-12 max-w-3xl">
          <h2 className="font-display text-3xl tracking-wide text-white md:text-4xl">
            Nine Campus Areas. One Platform.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted md:text-lg">
            Each area is a brand experience and a way the company grows — built to
            work on its own and stronger together inside the Athlete Houze campus.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {buildings.map((building, index) => (
            <BuildingCard
              key={building.id}
              building={building}
              onSelect={onSelect}
              index={index}
              highlighted={highlightedId === building.id}
            />
          ))}
        </div>
      </div>
    </SectionShell>
  );
}

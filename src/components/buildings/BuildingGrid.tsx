"use client";

import { BuildingCard } from "@/components/buildings/BuildingCard";
import { SectionShell } from "@/components/ui/SectionShell";
import { buildings, type Building } from "@/lib/buildings";

interface BuildingGridProps {
  onSelect: (building: Building) => void;
}

export function BuildingGrid({ onSelect }: BuildingGridProps) {
  return (
    <SectionShell id="districts" label="Campus Districts">
      <div className="mx-auto max-w-7xl">
        <div className="mb-12 max-w-3xl">
          <h2 className="font-display text-3xl tracking-wide text-white md:text-4xl">
            Nine Districts. One Ecosystem.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted md:text-lg">
            Each building is a revenue vertical, a brand experience, and a piece of
            infrastructure — designed to work independently and compound together inside
            the Athlete Houze campus.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {buildings.map((building, index) => (
            <BuildingCard
              key={building.id}
              building={building}
              onSelect={onSelect}
              index={index}
            />
          ))}
        </div>
      </div>
    </SectionShell>
  );
}

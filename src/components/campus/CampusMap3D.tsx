"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";
import { CarbonBackground } from "@/components/ui/CarbonBackground";
import { SectionShell } from "@/components/ui/SectionShell";
import { CampusMapFallback } from "@/components/campus/CampusMapFallback";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { buildings, type Building } from "@/lib/buildings";

const CampusScene = dynamic(
  () => import("@/components/campus/CampusScene").then((m) => m.CampusScene),
  { ssr: false },
);

function MapSkeleton() {
  return (
    <div className="flex h-[50vh] min-h-[400px] items-center justify-center md:h-[60vh]">
      <div className="font-hud text-sm tracking-widest text-muted uppercase animate-pulse">
        Initializing Campus...
      </div>
    </div>
  );
}

interface CampusMapSectionProps {
  onSelect: (building: Building) => void;
}

function CampusIndex({ onSelect }: { onSelect: (building: Building) => void }) {
  return (
    <div className="mt-6 border-t border-white/10 pt-6">
      <p className="mb-3 font-hud text-[10px] tracking-[0.25em] text-gold uppercase">
        Campus Area Index
      </p>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {buildings.map((building) => (
          <li key={building.id}>
            <button
              type="button"
              onClick={() => onSelect(building)}
              className="focus-ring flex w-full items-center gap-2 rounded-sm border border-white/10 bg-white/[0.03] px-3 py-2 text-left font-hud text-xs text-white/90 transition-colors hover:border-white/20 hover:bg-white/[0.06]"
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: building.accentColor }}
                aria-hidden
              />
              {building.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CampusMapSection({ onSelect }: CampusMapSectionProps) {
  const isMobile = useMediaQuery("(max-width: 768px)");
  const reducedMotion = useReducedMotion();

  if (isMobile === null) {
    return (
      <SectionShell id="campus-map" label="Digital Twin">
        <div className="mx-auto max-w-7xl">
          <CarbonBackground className="overflow-hidden rounded-sm border border-white/10">
            <MapSkeleton />
          </CarbonBackground>
        </div>
      </SectionShell>
    );
  }

  if (isMobile || reducedMotion) {
    return <CampusMapFallback onSelect={onSelect} />;
  }

  return (
    <SectionShell id="campus-map" label="Digital Twin">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="font-display text-3xl tracking-wide text-white md:text-4xl">
              Interactive Campus Map
            </h2>
            <p className="mt-3 max-w-xl text-base text-muted">
              Explore the digital campus. Select any area to see how it fits into
              Athlete Houze.
            </p>
          </div>
          <p className="font-hud text-xs tracking-[0.2em] text-gold uppercase">
            Drag to orbit · Click to explore
          </p>
        </div>

        <CarbonBackground className="overflow-hidden rounded-sm border border-white/10">
          <Suspense fallback={<MapSkeleton />}>
            <div className="h-[50vh] min-h-[400px] md:h-[60vh]">
              <CampusScene onSelect={onSelect} />
            </div>
          </Suspense>
        </CarbonBackground>

        <CampusIndex onSelect={onSelect} />
      </div>
    </SectionShell>
  );
}

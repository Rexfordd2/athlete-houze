"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";
import { CarbonBackground } from "@/components/ui/CarbonBackground";
import { SectionShell } from "@/components/ui/SectionShell";
import { CampusMapFallback } from "@/components/campus/CampusMapFallback";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import type { Building } from "@/lib/buildings";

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

export function CampusMapSection({ onSelect }: CampusMapSectionProps) {
  const isMobile = useMediaQuery("(max-width: 768px)");
  const reducedMotion = useReducedMotion();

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
              Orbit the digital twin. Select any district to explore its role inside
              the Athlete Houze ecosystem.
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
      </div>
    </SectionShell>
  );
}

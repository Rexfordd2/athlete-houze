"use client";

import { useState } from "react";
import { BuildingGrid } from "@/components/buildings/BuildingGrid";
import { BuildingModal } from "@/components/buildings/BuildingModal";
import { CampusMapSection } from "@/components/campus/CampusMap3D";
import { CinematicHero } from "@/components/hero/CinematicHero";
import { HUDOverlay, HUDStatsSection } from "@/components/hud/HUDOverlay";
import { InvestorSection } from "@/components/investor/InvestorSection";
import { SiteChrome } from "@/components/layout/SiteChrome";
import type { Building } from "@/lib/buildings";

export function CampusHome() {
  const [selectedBuilding, setSelectedBuilding] = useState<Building | null>(null);

  return (
    <>
      <SiteChrome />
      <main>
        <div className="relative">
          <CinematicHero />
          <HUDOverlay />
        </div>
        <CampusMapSection onSelect={setSelectedBuilding} />
        <BuildingGrid onSelect={setSelectedBuilding} />
        <HUDStatsSection />
        <InvestorSection />
      </main>
      <BuildingModal
        building={selectedBuilding}
        onClose={() => setSelectedBuilding(null)}
      />
    </>
  );
}

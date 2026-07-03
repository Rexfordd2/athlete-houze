"use client";

import { useCallback, useState } from "react";
import { BuildingGrid } from "@/components/buildings/BuildingGrid";
import { BuildingModal } from "@/components/buildings/BuildingModal";
import { CampusMapSection } from "@/components/campus/CampusMap3D";
import { EcosystemNarrative } from "@/components/campus/EcosystemNarrative";
import { CinematicHero } from "@/components/hero/CinematicHero";
import { HUDOverlay, HUDStatsSection } from "@/components/hud/HUDOverlay";
import { InvestorSection } from "@/components/investor/InvestorSection";
import { SiteChrome } from "@/components/layout/SiteChrome";
import type { Building } from "@/lib/buildings";

export function CampusHome() {
  const [selectedBuilding, setSelectedBuilding] = useState<Building | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const handleEnterDistrict = useCallback((building: Building) => {
    setSelectedBuilding(null);
    setHighlightedId(building.id);
    const el = document.getElementById(`district-${building.id}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => setHighlightedId(null), 2400);
  }, []);

  return (
    <>
      <SiteChrome />
      <div id="top" />
      <main aria-label="Athlete Houze — AI Growth Staff for the modern athlete">
        <div className="relative">
          <CinematicHero />
          <HUDOverlay />
        </div>
        <EcosystemNarrative onSelect={setSelectedBuilding} />
        <CampusMapSection onSelect={setSelectedBuilding} />
        <BuildingGrid
          onSelect={setSelectedBuilding}
          highlightedId={highlightedId}
        />
        <HUDStatsSection />
        <InvestorSection />
      </main>
      <BuildingModal
        building={selectedBuilding}
        onClose={() => setSelectedBuilding(null)}
        onEnter={handleEnterDistrict}
      />
    </>
  );
}

"use client";

import { useCallback, useState } from "react";
import { CarbonBackground } from "@/components/ui/CarbonBackground";
import { SectionShell } from "@/components/ui/SectionShell";
import { HERO_COPY } from "@/lib/ecosystem";
import { MockupNotice } from "./MockupNotice";
import { LegendPanel } from "./LegendPanel";
import { EcosystemMindMap } from "./EcosystemMindMap";
import { StakeholderMap } from "./StakeholderMap";
import { UserJourneyMap } from "./UserJourneyMap";
import { RoadmapLane } from "./RoadmapLane";
import { DataFlowMap } from "./DataFlowMap";
import { DetailDrawer, type DetailSelection } from "./DetailDrawer";
import { SystemNav } from "@/components/athlete-houze/SystemNav";
import { AthleteTypeGrid } from "@/components/athlete-houze/AthleteTypeGrid";

const SECTION_NAV = [
  { id: "ecosystem-map", label: "Mind Map" },
  { id: "stakeholders", label: "Stakeholders" },
  { id: "journey", label: "Journey" },
  { id: "now-vs-future", label: "Roadmap" },
  { id: "data-flow", label: "Data Flow" },
  { id: "athlete-types", label: "Athlete Types" },
];

export function EcosystemVisualExperience() {
  const [selection, setSelection] = useState<DetailSelection>(null);

  const handleSelect = useCallback((next: DetailSelection) => {
    setSelection(next);
  }, []);

  const handleClose = useCallback(() => {
    setSelection(null);
  }, []);

  return (
    <CarbonBackground className="min-h-screen text-white">
      <header className="relative z-10 border-b border-white/10 bg-graphite/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <MockupNotice variant="compact" />
            <h1 className="mt-1 font-display text-xl text-white md:text-2xl">Ecosystem Vision Map</h1>
            <p className="mt-1 max-w-xl text-sm text-muted">
              {HERO_COPY.subheadline} · {HERO_COPY.trustLine}
            </p>
            {selection ? (
              <p className="mt-2 inline-flex items-center gap-2 rounded-full border border-electric/40 bg-electric/10 px-3 py-1 font-hud text-[10px] uppercase tracking-wider text-electric">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-electric" aria-hidden />
                Detail drawer open
              </p>
            ) : null}
          </div>
          <SystemNav />
        </div>

        <nav
          aria-label="Ecosystem sections"
          className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-3 sm:px-6"
        >
          {SECTION_NAV.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className="shrink-0 rounded-sm border border-white/10 px-3 py-1.5 font-hud text-[10px] tracking-wider text-muted uppercase transition hover:border-gold/40 hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              {item.label}
            </a>
          ))}
        </nav>
      </header>

      <main id="main" className="relative z-10">
        <SectionShell id="ecosystem-map" label="Ecosystem Mind Map" className="!pt-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-electric/30 bg-electric/10 px-4 py-3">
            <p className="font-hud text-xs uppercase tracking-wider text-electric">
              Click a node to inspect · Tab to focus · Enter to open drawer
            </p>
            {selection?.type === "module" ? (
              <p className="text-xs text-gold">
                Selected: {selection.data.name.replace("Athlete Houze ", "")}
              </p>
            ) : (
              <p className="text-xs text-muted">No node selected</p>
            )}
          </div>
          <EcosystemMindMap onSelect={handleSelect} selectedId={selection?.type === "module" ? selection.data.id : null} />
          <div className="mt-6">
            <LegendPanel compact />
          </div>
        </SectionShell>

        <SectionShell id="stakeholders" label="Stakeholder Map">
          <StakeholderMap onSelect={handleSelect} />
        </SectionShell>

        <SectionShell id="journey" label="Customer Journey">
          <UserJourneyMap onSelect={handleSelect} />
        </SectionShell>

        <SectionShell id="now-vs-future" label="Now vs Future-State">
          <RoadmapLane onSelect={handleSelect} />
        </SectionShell>

        <SectionShell id="data-flow" label="How It Works Together">
          <DataFlowMap onSelect={handleSelect} />
        </SectionShell>

        <SectionShell id="athlete-types" label="Athlete Types" className="!pb-24">
          <p className="mb-4 max-w-lg text-xs text-muted">
            Tap a type to inspect — details open in the side drawer.
          </p>
          <AthleteTypeGrid />
        </SectionShell>
      </main>

      <DetailDrawer selection={selection} onClose={handleClose} />
    </CarbonBackground>
  );
}

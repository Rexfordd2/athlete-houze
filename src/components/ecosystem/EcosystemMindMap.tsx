"use client";

import { useCallback, useMemo, useState } from "react";
import { BuildingIcon } from "@/components/icons/EcosystemIcons";
import { cn } from "@/lib/cn";
import { ECOSYSTEM_MODULES, getCustomerFacingEcosystemModules } from "@/lib/ecosystem";
import {
  MIND_MAP_LAYOUT,
  moduleStatusToPhase,
  polarToPercent,
} from "@/lib/ecosystem/visual-map-data";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { motion } from "framer-motion";
import { ModuleNode } from "./ModuleNode";
import type { DetailSelection } from "./DetailDrawer";

const HUB_ID = "command-center";

interface EcosystemMindMapProps {
  onSelect?: (selection: DetailSelection) => void;
  selectedId?: string | null;
  className?: string;
}

export function EcosystemMindMap({ onSelect, selectedId: externalSelectedId, className }: EcosystemMindMapProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const reduced = useReducedMotion();

  const selectedId = externalSelectedId !== undefined ? externalSelectedId : internalSelectedId;

  const modules = useMemo(() => getCustomerFacingEcosystemModules(ECOSYSTEM_MODULES), []);
  const hub = modules.find((m) => m.id === HUB_ID)!;
  const satellites = modules.filter((m) => m.id !== HUB_ID);

  const handleSelect = useCallback(
    (id: string) => {
      if (externalSelectedId === undefined) {
        setInternalSelectedId(id);
      }
      const mod = modules.find((m) => m.id === id);
      if (mod) onSelect?.({ type: "module", data: mod });
    },
    [modules, onSelect, externalSelectedId],
  );

  const activeId = hoveredId ?? selectedId;

  return (
    <div className={cn("relative", className)}>
      <div className="relative mx-auto aspect-square w-full max-w-3xl">
        <div
          className="absolute inset-[8%] rounded-full border border-white/5 bg-[radial-gradient(circle,rgba(201,169,98,0.08)_0%,transparent_70%)]"
          aria-hidden
        />

        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="xMidYMid meet"
          aria-hidden
        >
          {satellites.map((mod) => {
            const layout = MIND_MAP_LAYOUT[mod.id] ?? { angle: 0, ring: 1 };
            const radius = layout.ring === 2 ? 38 : 32;
            const pos = polarToPercent(layout.angle, radius);
            const active = activeId === mod.id || activeId === HUB_ID;
            return (
              <motion.line
                key={mod.id}
                x1={50}
                y1={50}
                x2={pos.x}
                y2={pos.y}
                stroke={mod.accentColor}
                strokeWidth={active ? 0.35 : 0.2}
                strokeOpacity={active ? 0.85 : 0.3}
                strokeLinecap="round"
                strokeDasharray={reduced ? undefined : "1.2 1.2"}
                animate={reduced ? undefined : { strokeDashoffset: [0, -4] }}
                transition={
                  reduced ? undefined : { duration: 2.5, repeat: Infinity, ease: "linear" }
                }
              />
            );
          })}
        </svg>

        <div className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
          <button
            type="button"
            onClick={() => handleSelect(HUB_ID)}
            onMouseEnter={() => setHoveredId(HUB_ID)}
            onMouseLeave={() => setHoveredId(null)}
            className={cn(
              "group flex flex-col items-center gap-2 transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
              (selectedId === HUB_ID || hoveredId === HUB_ID) && "scale-110",
            )}
            aria-label="Athlete Houze Command Center hub"
          >
            <div
              className={cn(
                "relative flex h-24 w-24 items-center justify-center rounded-full border-2 bg-graphite/95 sm:h-28 sm:w-28",
                selectedId === HUB_ID || hoveredId === HUB_ID
                  ? "border-gold/70 shadow-[0_0_32px_rgba(201,169,98,0.5)]"
                  : "border-gold/40 shadow-[0_0_20px_rgba(201,169,98,0.25)]",
              )}
            >
              <div
                className="absolute inset-0 animate-pulse rounded-full opacity-50"
                style={{
                  background: `radial-gradient(circle, ${hub.accentColor}55 0%, transparent 70%)`,
                }}
                aria-hidden
              />
              <BuildingIcon
                id="central-plaza"
                color={hub.accentColor}
                className="relative h-12 w-12 sm:h-14 sm:w-14"
              />
            </div>
            <div className="max-w-[8rem] text-center">
              <p className="font-display text-xs text-white sm:text-sm">Command Center</p>
              <p className="text-[10px] text-gold">AI Growth Staff Hub</p>
            </div>
          </button>
        </div>

        {satellites.map((mod) => {
          const layout = MIND_MAP_LAYOUT[mod.id] ?? { angle: 0, ring: 1 };
          const radius = layout.ring === 2 ? 38 : 32;
          const pos = polarToPercent(layout.angle, radius);
          const phase = moduleStatusToPhase(mod.status);
          const shortSummary = mod.description.split(".")[0] + ".";

          return (
            <ModuleNode
              key={mod.id}
              id={mod.id}
              label={mod.name.replace("Athlete Houze ", "")}
              alias={mod.aliases?.[0]}
              accentColor={mod.accentColor}
              phase={phase}
              buildingId={mod.buildingId}
              shortSummary={shortSummary}
              selected={selectedId === mod.id}
              highlighted={hoveredId === mod.id}
              onSelect={handleSelect}
              onMouseEnter={() => setHoveredId(mod.id)}
              onMouseLeave={() => setHoveredId(null)}
              style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
            />
          );
        })}
      </div>
    </div>
  );
}

"use client";

import { motion } from "framer-motion";
import { BuildingIcon } from "@/components/icons/EcosystemIcons";
import { CarbonBackground } from "@/components/ui/CarbonBackground";
import { SectionShell } from "@/components/ui/SectionShell";
import { buildings, type Building } from "@/lib/buildings";

interface CampusMapFallbackProps {
  onSelect: (building: Building) => void;
}

export function CampusMapFallback({ onSelect }: CampusMapFallbackProps) {
  const positions: Record<string, { top: string; left: string }> = {
    "central-plaza": { top: "50%", left: "50%" },
    "monster-mastery": { top: "68%", left: "28%" },
    "vanta-lab": { top: "68%", left: "72%" },
    "gamespeed-arena": { top: "38%", left: "18%" },
    "nilroster-tower": { top: "38%", left: "82%" },
    "nil-base-ops": { top: "22%", left: "32%" },
    "secrets-academy": { top: "22%", left: "68%" },
    "rex-recovery": { top: "82%", left: "50%" },
    "iron-grid": { top: "12%", left: "50%" },
  };

  return (
    <SectionShell id="campus-map" label="Digital Twin">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 text-center">
          <h2 className="font-display text-2xl tracking-wide text-white md:text-3xl">
            Campus Map
          </h2>
          <p className="mt-2 font-hud text-sm text-muted">
            Nine campus areas on the virtual campus — tap to explore
          </p>
        </div>

        <CarbonBackground className="relative aspect-square overflow-hidden rounded-sm border border-white/10 md:aspect-[16/10]">
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden
          >
            {buildings
              .filter((b) => b.id !== "central-plaza")
              .map((building) => {
                const hubPos = { x: 50, y: 50 };
                const posMap: Record<string, { x: number; y: number }> = {
                  "monster-mastery": { x: 28, y: 68 },
                  "vanta-lab": { x: 72, y: 68 },
                  "gamespeed-arena": { x: 18, y: 38 },
                  "nilroster-tower": { x: 82, y: 38 },
                  "nil-base-ops": { x: 32, y: 22 },
                  "secrets-academy": { x: 68, y: 22 },
                  "rex-recovery": { x: 50, y: 82 },
                  "iron-grid": { x: 50, y: 12 },
                };
                const pos = posMap[building.id];
                if (!pos) return null;
                return (
                  <line
                    key={building.id}
                    x1={hubPos.x}
                    y1={hubPos.y}
                    x2={pos.x}
                    y2={pos.y}
                    stroke={`${building.accentColor}44`}
                    strokeWidth="0.3"
                    strokeDasharray="1 1"
                  />
                );
              })}
          </svg>

          <div className="absolute inset-0 flex items-center justify-center">
            <div className="h-[70%] w-[70%] rounded-full border border-white/5 bg-white/[0.02]" />
            <div className="absolute h-[40%] w-[40%] rounded-full border border-gold/20" />
          </div>

          {buildings.map((building) => {
            const pos = positions[building.id];
            return (
              <motion.button
                key={building.id}
                type="button"
                initial={{ opacity: 0, scale: 0.8 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                whileTap={{ scale: 0.95 }}
                onClick={() => onSelect(building)}
                className="absolute z-10 flex max-w-[100px] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5 sm:max-w-[120px]"
                style={{ top: pos.top, left: pos.left }}
              >
                <div
                  className="flex h-12 w-12 items-center justify-center rounded-sm border p-2 transition-transform active:scale-95"
                  style={{
                    borderColor: `${building.accentColor}66`,
                    backgroundColor: `${building.accentColor}20`,
                    boxShadow: `0 0 20px ${building.accentColor}33`,
                  }}
                >
                  <BuildingIcon
                    id={building.iconId}
                    color={building.accentColor}
                    className="h-8 w-8"
                  />
                </div>
                <span className="line-clamp-2 text-center font-hud text-[9px] leading-tight tracking-wide text-white/80 sm:text-[10px]">
                  {building.name}
                </span>
              </motion.button>
            );
          })}
        </CarbonBackground>
      </div>
    </SectionShell>
  );
}

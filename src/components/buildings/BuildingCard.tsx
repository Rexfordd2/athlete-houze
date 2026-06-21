"use client";

import { motion } from "framer-motion";
import { BuildingIcon } from "@/components/icons/EcosystemIcons";
import type { Building } from "@/lib/buildings";
import { cn } from "@/lib/cn";

interface BuildingCardProps {
  building: Building;
  onSelect: (building: Building) => void;
  index: number;
}

export function BuildingCard({ building, onSelect, index }: BuildingCardProps) {
  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ delay: index * 0.05, duration: 0.5 }}
      whileHover={{ y: -6, scale: 1.01 }}
      onClick={() => onSelect(building)}
      className={cn(
        "group glass-hud hud-bracket relative w-full cursor-pointer overflow-hidden p-6 text-left transition-all duration-300",
        "hover:border-white/20",
      )}
      style={{
        boxShadow: `0 0 0 0 ${building.accentColor}00`,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = `0 8px 40px ${building.accentColor}33`;
        e.currentTarget.style.borderColor = `${building.accentColor}66`;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = `0 0 0 0 ${building.accentColor}00`;
        e.currentTarget.style.borderColor = "";
      }}
    >
      <div
        className="absolute top-0 right-0 left-0 h-0.5 opacity-60 transition-opacity group-hover:opacity-100"
        style={{ backgroundColor: building.accentColor }}
      />

      <div className="flex items-start gap-4">
        <div
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-sm p-2"
          style={{ backgroundColor: `${building.accentColor}15` }}
        >
          <BuildingIcon
            id={building.iconId}
            color={building.accentColor}
            className="h-10 w-10"
          />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-sm leading-snug tracking-wide text-white md:text-base">
            {building.name}
          </h3>
          <p className="mt-2 font-hud text-xs leading-relaxed text-muted">
            {building.tagline}
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <span
          className="font-hud text-[10px] tracking-[0.2em] uppercase"
          style={{ color: building.accentColor }}
        >
          View District
        </span>
        <motion.span
          className="text-muted group-hover:translate-x-1 transition-transform"
          aria-hidden
        >
          →
        </motion.span>
      </div>
    </motion.button>
  );
}

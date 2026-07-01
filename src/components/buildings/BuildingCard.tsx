"use client";

import { motion } from "framer-motion";
import { BuildingIcon } from "@/components/icons/EcosystemIcons";
import type { Building } from "@/lib/buildings";
import { cn } from "@/lib/cn";

function roleSnippet(role: string, max = 120) {
  const sentence = role.split(/(?<=[.!?])\s+/)[0] ?? role;
  return sentence.length > max ? `${sentence.slice(0, max).trim()}…` : sentence;
}

interface BuildingCardProps {
  building: Building;
  onSelect: (building: Building) => void;
  index: number;
  highlighted?: boolean;
}

export function BuildingCard({
  building,
  onSelect,
  index,
  highlighted = false,
}: BuildingCardProps) {
  const districtNum = String(index + 1).padStart(2, "0");

  return (
    <motion.button
      type="button"
      id={`district-${building.id}`}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ delay: index * 0.05, duration: 0.5 }}
      whileHover={{ y: -6, scale: 1.01 }}
      onClick={() => onSelect(building)}
      className={cn(
        "group focus-ring glass-hud hud-bracket relative w-full cursor-pointer overflow-hidden p-6 text-left transition-all duration-300",
        "hover:border-white/20",
        highlighted && "district-highlight ring-2",
      )}
      style={{
        boxShadow: highlighted
          ? `0 0 40px ${building.accentColor}44`
          : `0 0 0 0 ${building.accentColor}00`,
        ...(highlighted ? { borderColor: `${building.accentColor}88` } : {}),
      }}
      onMouseEnter={(e) => {
        if (highlighted) return;
        e.currentTarget.style.boxShadow = `0 8px 40px ${building.accentColor}33`;
        e.currentTarget.style.borderColor = `${building.accentColor}66`;
      }}
      onMouseLeave={(e) => {
        if (highlighted) return;
        e.currentTarget.style.boxShadow = `0 0 0 0 ${building.accentColor}00`;
        e.currentTarget.style.borderColor = "";
      }}
    >
      <div
        className="absolute top-0 right-0 left-0 h-0.5 opacity-60 transition-opacity group-hover:opacity-100"
        style={{ backgroundColor: building.accentColor }}
      />

      <span
        className="absolute top-4 right-4 font-display text-xs tracking-widest"
        style={{ color: `${building.accentColor}99` }}
        aria-hidden
      >
        {districtNum}
      </span>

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
        <div className="min-w-0 flex-1 pr-6">
          <h3 className="font-display text-sm leading-snug tracking-wide text-white md:text-base">
            {building.name}
          </h3>
          <p className="mt-2 font-hud text-xs leading-relaxed text-muted">
            {building.tagline}
          </p>
          <p className="mt-2 line-clamp-2 font-hud text-[11px] leading-relaxed text-white/60">
            {roleSnippet(building.role)}
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <span
          className="font-hud text-[10px] tracking-[0.2em] uppercase"
          style={{ color: building.accentColor }}
        >
          {building.ctaLabel}
        </span>
        <motion.span
          className="text-muted transition-transform group-hover:translate-x-1"
          aria-hidden
        >
          →
        </motion.span>
      </div>
    </motion.button>
  );
}

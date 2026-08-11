"use client";

import { BuildingIcon } from "@/components/icons/EcosystemIcons";
import { cn } from "@/lib/cn";
import type { PhaseLabel } from "@/lib/ecosystem/visual-map-data";
import type { BuildingIconId } from "@/components/icons/EcosystemIcons";

const PHASE_STYLES: Record<PhaseLabel, string> = {
  Now: "border-emerald/50 bg-emerald/15 text-emerald",
  "Near-Term": "border-gold/50 bg-gold/15 text-gold-light",
  Future: "border-electric/50 bg-electric/15 text-electric",
};

interface ModuleNodeProps {
  id: string;
  label: string;
  alias?: string;
  accentColor: string;
  phase: PhaseLabel;
  buildingId?: BuildingIconId;
  shortSummary?: string;
  selected?: boolean;
  highlighted?: boolean;
  size?: "sm" | "md" | "lg";
  onSelect?: (id: string) => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  className?: string;
  style?: React.CSSProperties;
}

function ModuleInitial({ label, color }: { label: string; color: string }) {
  const initial = label.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase() || "AH";
  return (
    <span className="font-hud text-[10px] font-bold" style={{ color }}>
      {initial}
    </span>
  );
}

export function ModuleNode({
  id,
  label,
  alias,
  accentColor,
  phase,
  buildingId,
  shortSummary,
  selected = false,
  highlighted = false,
  size = "md",
  onSelect,
  onMouseEnter,
  onMouseLeave,
  className,
  style,
}: ModuleNodeProps) {
  const sizeClasses = {
    sm: "h-14 w-14",
    md: "h-[4.5rem] w-[4.5rem] sm:h-20 sm:w-20",
    lg: "h-24 w-24 sm:h-28 sm:w-28",
  };

  const active = selected || highlighted;

  return (
    <button
      type="button"
      onClick={() => onSelect?.(id)}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={cn(
        "group absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5 text-center transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
        active && "z-20 scale-110",
        !active && "hover:z-10 hover:scale-105",
        className,
      )}
      style={style}
      aria-pressed={selected}
      aria-expanded={selected}
      aria-label={`Inspect ${label}${alias ? ` (${alias})` : ""} — ${phase}. Click for details.`}
    >
      <div
        className={cn(
          "relative flex items-center justify-center rounded-full border-2 bg-graphite/90 shadow-lg backdrop-blur-sm transition-all",
          sizeClasses[size],
          active
            ? "border-gold/70 shadow-[0_0_24px_rgba(201,169,98,0.45)] ring-2 ring-electric/50"
            : "border-white/15 group-hover:border-white/35 group-hover:shadow-[0_0_16px_rgba(0,180,255,0.25)]",
        )}
        style={{
          boxShadow: active ? `0 0 28px ${accentColor}55` : undefined,
        }}
      >
        <div
          className={cn(
            "absolute inset-0 rounded-full opacity-40",
            !active && "animate-pulse",
          )}
          style={{ background: `radial-gradient(circle, ${accentColor}44 0%, transparent 70%)` }}
          aria-hidden
        />
        <div className="relative flex h-8 w-8 items-center justify-center sm:h-9 sm:w-9">
          {buildingId ? (
            <BuildingIcon id={buildingId} color={accentColor} className="h-full w-full" />
          ) : (
            <ModuleInitial label={label} color={accentColor} />
          )}
        </div>
        <span
          className={cn(
            "absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-sm border px-1 py-px font-hud text-[7px] tracking-wider uppercase",
            PHASE_STYLES[phase],
          )}
        >
          {phase}
        </span>
      </div>
      <div className="max-w-[5.5rem] sm:max-w-[6.5rem]">
        <p
          className={cn(
            "font-display text-[10px] leading-tight tracking-wide sm:text-xs",
            active ? "text-white" : "text-white/85",
          )}
        >
          {label}
        </p>
        {alias && (
          <p className="text-[9px] text-muted leading-tight">{alias}</p>
        )}
        {active ? (
          <p className="mt-0.5 font-hud text-[8px] uppercase tracking-wider text-electric">
            Inspect →
          </p>
        ) : (
          <p className="mt-0.5 font-hud text-[8px] uppercase tracking-wider text-muted/60 opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
            Inspect
          </p>
        )}
        {shortSummary && active && (
          <p className="mt-0.5 text-[9px] leading-snug text-muted">{shortSummary}</p>
        )}
      </div>
    </button>
  );
}

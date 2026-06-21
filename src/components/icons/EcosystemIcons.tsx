import type { SVGProps } from "react";
import { cn } from "@/lib/cn";
import { LogoBadge } from "@/components/brand/Logo";

type IconProps = SVGProps<SVGSVGElement> & { className?: string; color?: string };

export function CentralPlazaIcon({ className, color = "#c9a962", ...props }: IconProps) {
  return <LogoBadge className={cn(className)} style={{ color }} {...props} />;
}

export function MonsterMasteryIcon({ className, color = "#d4af37", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={cn("h-full w-full", className)} {...props}>
      <path
        d="M8 52 L8 12 L20 12 L32 36 L44 12 L56 12 L56 52 L44 52 L44 28 L32 52 L20 28 L20 52 Z"
        fill={color}
      />
    </svg>
  );
}

export function VantaLabIcon({ className, color = "#00b4ff", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={cn("h-full w-full", className)} {...props}>
      <path d="M32 8 L56 52 L44 52 L32 32 L20 52 L8 52 Z" fill={color} opacity="0.4" />
      <path d="M32 16 L50 48 L40 48 L32 34 L24 48 L14 48 Z" fill={color} opacity="0.7" />
      <path d="M32 24 L44 44 L36 44 L32 36 L28 44 L20 44 Z" fill={color} />
    </svg>
  );
}

export function GameSpeedIcon({ className, color = "#8b5cf6", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={cn("h-full w-full", className)} {...props}>
      <circle cx="32" cy="32" r="24" stroke={color} strokeWidth="2" fill="none" />
      <circle cx="32" cy="32" r="4" fill={color} />
      <line x1="32" y1="8" x2="32" y2="20" stroke={color} strokeWidth="2" />
      <line x1="32" y1="44" x2="32" y2="56" stroke={color} strokeWidth="2" />
      <line x1="8" y1="32" x2="20" y2="32" stroke={color} strokeWidth="2" />
      <line x1="44" y1="32" x2="56" y2="32" stroke={color} strokeWidth="2" />
    </svg>
  );
}

export function NILRosterIcon({ className, color = "#22c55e", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={cn("h-full w-full", className)} {...props}>
      <path
        d="M16 52 L16 12 L28 12 L28 40 L36 12 L48 12 L48 52 L36 52 L36 24 L28 52 Z"
        fill={color}
      />
    </svg>
  );
}

export function NILBaseIcon({ className, color = "#06b6d4", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={cn("h-full w-full", className)} {...props}>
      <polygon
        points="32,8 52,20 52,44 32,56 12,44 12,20"
        stroke={color}
        strokeWidth="2"
        fill="none"
      />
      <rect x="26" y="26" width="12" height="12" fill={color} />
      <line x1="32" y1="8" x2="32" y2="26" stroke={color} strokeWidth="1.5" />
      <line x1="52" y1="20" x2="38" y2="32" stroke={color} strokeWidth="1.5" />
      <line x1="52" y1="44" x2="38" y2="32" stroke={color} strokeWidth="1.5" />
      <line x1="12" y1="44" x2="26" y2="32" stroke={color} strokeWidth="1.5" />
      <line x1="12" y1="20" x2="26" y2="32" stroke={color} strokeWidth="1.5" />
    </svg>
  );
}

export function SecretsAcademyIcon({ className, color = "#eab308", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={cn("h-full w-full", className)} {...props}>
      <path d="M8 20 L32 8 L56 20 L32 32 Z" fill={color} opacity="0.6" />
      <path d="M12 24 L32 36 L52 24 L32 56 Z" fill={color} />
      <line x1="32" y1="36" x2="32" y2="56" stroke="#08090c" strokeWidth="1" />
    </svg>
  );
}

export function RexRecoveryIcon({ className, color = "#10b981", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={cn("h-full w-full", className)} {...props}>
      <ellipse cx="32" cy="40" rx="20" ry="12" fill={color} opacity="0.3" />
      <path
        d="M32 12 C20 28 14 36 14 44 C14 50 22 54 32 54 C42 54 50 50 50 44 C50 36 44 28 32 12 Z"
        fill={color}
      />
      <path
        d="M32 20 C26 32 24 38 24 42 C24 46 28 48 32 48 C36 48 40 46 40 42 C40 38 38 32 32 20 Z"
        fill="#08090c"
        opacity="0.25"
      />
    </svg>
  );
}

export function IronGridIcon({ className, color = "#f97316", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={cn("h-full w-full", className)} {...props}>
      <rect x="8" y="8" width="48" height="48" stroke={color} strokeWidth="2" fill="none" />
      <path
        d="M16 48 L16 16 L28 16 L28 36 L36 16 L48 16 L48 48 L36 48 L36 28 L28 48 Z"
        fill={color}
      />
    </svg>
  );
}

export type BuildingIconId =
  | "central-plaza"
  | "monster-mastery"
  | "vanta-lab"
  | "gamespeed-arena"
  | "nilroster-tower"
  | "nil-base-ops"
  | "secrets-academy"
  | "rex-recovery"
  | "iron-grid";

const iconMap = {
  "central-plaza": CentralPlazaIcon,
  "monster-mastery": MonsterMasteryIcon,
  "vanta-lab": VantaLabIcon,
  "gamespeed-arena": GameSpeedIcon,
  "nilroster-tower": NILRosterIcon,
  "nil-base-ops": NILBaseIcon,
  "secrets-academy": SecretsAcademyIcon,
  "rex-recovery": RexRecoveryIcon,
  "iron-grid": IronGridIcon,
} as const;

export function BuildingIcon({
  id,
  color,
  className,
}: {
  id: BuildingIconId;
  color?: string;
  className?: string;
}) {
  const Icon = iconMap[id];
  return <Icon color={color} className={className} />;
}

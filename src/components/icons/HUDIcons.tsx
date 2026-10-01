import type { SVGProps } from "react";
import { cn } from "@/lib/cn";

type IconProps = SVGProps<SVGSVGElement> & { className?: string };

const stroke = "currentColor";

export function PerformanceIcon({ className, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn("h-5 w-5", className)} {...props}>
      <circle cx="12" cy="12" r="9" stroke={stroke} strokeWidth="1.5" />
      <path d="M12 12 L12 6" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
      <path d="M12 12 L16 14" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function AnalyticsIcon({ className, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn("h-5 w-5", className)} {...props}>
      <rect x="4" y="14" width="4" height="6" stroke={stroke} strokeWidth="1.5" />
      <rect x="10" y="10" width="4" height="10" stroke={stroke} strokeWidth="1.5" />
      <rect x="16" y="6" width="4" height="14" stroke={stroke} strokeWidth="1.5" />
    </svg>
  );
}

export function TrainingIcon({ className, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn("h-5 w-5", className)} {...props}>
      <circle cx="12" cy="12" r="8" stroke={stroke} strokeWidth="1.5" />
      <circle cx="12" cy="12" r="2" fill={stroke} />
      <line x1="12" y1="4" x2="12" y2="7" stroke={stroke} strokeWidth="1.5" />
      <line x1="12" y1="17" x2="12" y2="20" stroke={stroke} strokeWidth="1.5" />
      <line x1="4" y1="12" x2="7" y2="12" stroke={stroke} strokeWidth="1.5" />
      <line x1="17" y1="12" x2="20" y2="12" stroke={stroke} strokeWidth="1.5" />
    </svg>
  );
}

export function RecoveryIcon({ className, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn("h-5 w-5", className)} {...props}>
      <path
        d="M12 20 C8 16 5 13 5 9 C5 6 7 4 10 4 C11.5 4 12.5 4.5 13 5.5 C13.5 4.5 14.5 4 16 4 C19 4 21 6 21 9 C21 13 18 16 14 20 L12 20 Z"
        stroke={stroke}
        strokeWidth="1.5"
      />
      <path d="M6 14 L8 12 L10 14 L14 10" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function EducationIcon({ className, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn("h-5 w-5", className)} {...props}>
      <path d="M2 8 L12 3 L22 8 L12 13 Z" stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M6 10 L6 16 C6 18 9 20 12 20 C15 20 18 18 18 16 L18 10" stroke={stroke} strokeWidth="1.5" />
    </svg>
  );
}

export function CommunityIcon({ className, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn("h-5 w-5", className)} {...props}>
      <circle cx="9" cy="8" r="3" stroke={stroke} strokeWidth="1.5" />
      <circle cx="16" cy="10" r="2.5" stroke={stroke} strokeWidth="1.5" />
      <path d="M3 20 C3 16 6 14 9 14 C12 14 15 16 15 20" stroke={stroke} strokeWidth="1.5" />
      <path d="M15 18 C15 16 16 15 18 15 C20 15 21 16 21 18" stroke={stroke} strokeWidth="1.5" />
    </svg>
  );
}

export function PartnershipsIcon({ className, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn("h-5 w-5", className)} {...props}>
      <path d="M4 12 L8 8 L12 12 L16 8 L20 12" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
      <path d="M6 14 C6 17 8 19 12 19 C16 19 18 17 18 14" stroke={stroke} strokeWidth="1.5" />
    </svg>
  );
}

export function AchievementIcon({ className, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn("h-5 w-5", className)} {...props}>
      <path d="M6 4 L18 4 L16 10 L20 10 L12 20 L12 14 L8 14 L12 10 L8 4 Z" stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="8" y="18" width="8" height="3" stroke={stroke} strokeWidth="1.5" />
    </svg>
  );
}

export type HUDIconId =
  | "performance"
  | "analytics"
  | "training"
  | "recovery"
  | "education"
  | "community"
  | "partnerships"
  | "achievement";

const hudIconMap = {
  performance: PerformanceIcon,
  analytics: AnalyticsIcon,
  training: TrainingIcon,
  recovery: RecoveryIcon,
  education: EducationIcon,
  community: CommunityIcon,
  partnerships: PartnershipsIcon,
  achievement: AchievementIcon,
} as const;

export function HUDIcon({ id, className }: { id: HUDIconId; className?: string }) {
  const Icon = hudIconMap[id];
  return <Icon className={className} />;
}

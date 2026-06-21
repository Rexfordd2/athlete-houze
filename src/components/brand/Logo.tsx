import type { SVGProps } from "react";
import { cn } from "@/lib/cn";

type IconProps = SVGProps<SVGSVGElement> & { className?: string };

export function AHMonogram({ className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("h-full w-full", className)}
      {...props}
    >
      <defs>
        <linearGradient id="ahGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f0d78c" />
          <stop offset="50%" stopColor="#c9a962" />
          <stop offset="100%" stopColor="#8a7028" />
        </linearGradient>
      </defs>
      <path
        d="M8 56 L32 8 L40 8 L24 44 L32 44 L36 56 Z"
        fill="url(#ahGold)"
      />
      <path
        d="M36 8 L36 20 L48 20 L48 8 L56 8 L56 56 L48 56 L48 28 L36 28 L36 56 L28 56 L28 8 Z"
        fill="url(#ahGold)"
      />
    </svg>
  );
}

export function Wordmark({ className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 320 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("h-auto w-full max-w-xs", className)}
      {...props}
    >
      <text
        x="0"
        y="22"
        fill="#f5f5f7"
        fontFamily="var(--font-orbitron), sans-serif"
        fontSize="18"
        fontWeight="700"
        letterSpacing="0.2em"
      >
        ATHLETE
      </text>
      <text
        x="0"
        y="44"
        fill="url(#wordGold)"
        fontFamily="var(--font-orbitron), sans-serif"
        fontSize="18"
        fontWeight="700"
        letterSpacing="0.35em"
      >
        HOUZE
      </text>
      <defs>
        <linearGradient id="wordGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f0d78c" />
          <stop offset="100%" stopColor="#c9a962" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function LogoBadge({ className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("h-full w-full", className)}
      {...props}
    >
      <circle cx="60" cy="60" r="56" stroke="#c9a962" strokeWidth="1.5" fill="#0a0a0c" />
      <circle cx="60" cy="60" r="48" stroke="rgba(201,169,98,0.4)" strokeWidth="1" fill="none" />
      <text
        x="60"
        y="18"
        textAnchor="middle"
        fill="#c9a962"
        fontSize="6"
        letterSpacing="0.15em"
        fontFamily="var(--font-orbitron), sans-serif"
      >
        EST. 2023
      </text>
      <g transform="translate(28, 28) scale(1)">
        <AHMonogram />
      </g>
      <text
        x="60"
        y="108"
        textAnchor="middle"
        fill="#f5f5f7"
        fontSize="5.5"
        letterSpacing="0.12em"
        fontFamily="var(--font-orbitron), sans-serif"
      >
        ATHLETE HOUZE
      </text>
    </svg>
  );
}

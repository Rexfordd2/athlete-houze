"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/cn";
import { useReducedMotion } from "@/hooks/useReducedMotion";

interface AnimatedConnectorProps {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color?: string;
  active?: boolean;
  className?: string;
  viewBox?: string;
}

export function AnimatedConnector({
  x1,
  y1,
  x2,
  y2,
  color = "#c9a962",
  active = false,
  className,
  viewBox = "0 0 100 100",
}: AnimatedConnectorProps) {
  const reduced = useReducedMotion();

  return (
    <svg
      className={cn("pointer-events-none absolute inset-0 h-full w-full", className)}
      viewBox={viewBox}
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id={`conn-grad-${x1}-${y1}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={color} stopOpacity={active ? 0.7 : 0.25} />
          <stop offset="50%" stopColor={color} stopOpacity={active ? 1 : 0.45} />
          <stop offset="100%" stopColor={color} stopOpacity={active ? 0.7 : 0.25} />
        </linearGradient>
      </defs>
      <motion.line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={`url(#conn-grad-${x1}-${y1})`}
        strokeWidth={active ? 0.35 : 0.2}
        strokeLinecap="round"
        initial={false}
        animate={
          reduced
            ? { strokeDashoffset: 0 }
            : { strokeDashoffset: [0, -4, 0] }
        }
        transition={
          reduced
            ? undefined
            : { duration: 2.5, repeat: Infinity, ease: "linear" }
        }
        strokeDasharray={reduced ? undefined : "1.5 1.5"}
      />
      {!reduced && active && (
        <motion.circle
          r={0.6}
          fill={color}
          initial={{ offsetDistance: "0%" }}
          animate={{ offsetDistance: "100%" }}
          transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
          style={{
            offsetPath: `path('M ${x1} ${y1} L ${x2} ${y2}')`,
          }}
        />
      )}
    </svg>
  );
}

interface FlowConnectorProps {
  path: string;
  color?: string;
  active?: boolean;
  className?: string;
}

export function FlowConnector({
  path,
  color = "#00b4ff",
  active = false,
  className,
}: FlowConnectorProps) {
  const reduced = useReducedMotion();

  return (
    <svg
      className={cn("pointer-events-none absolute inset-0 h-full w-full", className)}
      viewBox="0 0 100 20"
      preserveAspectRatio="none"
      aria-hidden
    >
      <motion.path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth={active ? 0.5 : 0.3}
        strokeOpacity={active ? 0.9 : 0.35}
        strokeLinecap="round"
        strokeDasharray={reduced ? undefined : "2 1.5"}
        animate={reduced ? undefined : { strokeDashoffset: [0, -6] }}
        transition={reduced ? undefined : { duration: 2, repeat: Infinity, ease: "linear" }}
      />
    </svg>
  );
}

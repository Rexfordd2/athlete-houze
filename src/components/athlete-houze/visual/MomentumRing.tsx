"use client";

import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/cn";

interface MomentumRingProps {
  score: number;
  size?: number;
  label?: string;
  sublabel?: string;
  className?: string;
}

export function MomentumRing({
  score,
  size = 160,
  label = "Momentum",
  sublabel,
  className,
}: MomentumRingProps) {
  const reduced = useReducedMotion();
  const stroke = 8;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;

  return (
    <div className={cn("relative inline-flex flex-col items-center", className)}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth={stroke}
          />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="url(#momentum-gradient)"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: reduced ? offset : offset }}
            transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
          />
          <defs>
            <linearGradient id="momentum-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f0d78c" />
              <stop offset="50%" stopColor="#c9a962" />
              <stop offset="100%" stopColor="#00b4ff" />
            </linearGradient>
          </defs>
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <motion.span
            className="font-display text-4xl text-white"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.5, duration: 0.4 }}
          >
            {score}
          </motion.span>
        </div>
        <motion.div
          className="pointer-events-none absolute inset-0 rounded-full"
          animate={
            reduced
              ? undefined
              : {
                  boxShadow: [
                    "0 0 0 0 rgba(201,169,98,0)",
                    "0 0 24px 4px rgba(201,169,98,0.25)",
                    "0 0 0 0 rgba(201,169,98,0)",
                  ],
                }
          }
          transition={{ duration: 3, repeat: Infinity }}
        />
      </div>
      <p className="mt-3 font-hud text-xs uppercase tracking-[0.2em] text-gold">{label}</p>
      {sublabel ? <p className="mt-1 max-w-[200px] text-center text-[10px] text-muted">{sublabel}</p> : null}
    </div>
  );
}

interface MomentumBarsProps {
  training: number;
  proof: number;
  visibility: number;
  readiness: number;
}

export function MomentumBars({ training, proof, visibility, readiness }: MomentumBarsProps) {
  const rows = [
    { label: "Training", value: training, color: "#c9a962" },
    { label: "Proof", value: proof, color: "#00b4ff" },
    { label: "Visibility", value: visibility, color: "#10b981" },
    { label: "Readiness", value: readiness, color: "#a78bfa" },
  ];

  return (
    <div className="space-y-3">
      {rows.map((row, i) => (
        <div key={row.label}>
          <div className="flex justify-between text-xs text-muted">
            <span>{row.label}</span>
            <span>{row.value}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
            <motion.div
              className="h-full rounded-full"
              style={{ background: row.color }}
              initial={{ width: 0 }}
              animate={{ width: `${row.value}%` }}
              transition={{ duration: 0.8, delay: 0.3 + i * 0.1, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

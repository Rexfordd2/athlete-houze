"use client";

import { motion, useReducedMotion } from "framer-motion";

const FLOATING_ICONS = [
  { id: 1, x: "12%", y: "18%", delay: 0, size: 32 },
  { id: 2, x: "78%", y: "22%", delay: 0.4, size: 28 },
  { id: 3, x: "85%", y: "65%", delay: 0.8, size: 24 },
  { id: 4, x: "8%", y: "72%", delay: 1.2, size: 26 },
  { id: 5, x: "45%", y: "8%", delay: 0.6, size: 22 },
];

export function FloatingIconCluster() {
  const reduced = useReducedMotion();

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {FLOATING_ICONS.map((icon) => (
        <motion.div
          key={icon.id}
          className="absolute rounded-lg border border-white/5 bg-white/[0.03] backdrop-blur-sm"
          style={{
            left: icon.x,
            top: icon.y,
            width: icon.size,
            height: icon.size,
          }}
          animate={
            reduced
              ? undefined
              : {
                  y: [0, -8, 0],
                  opacity: [0.3, 0.6, 0.3],
                }
          }
          transition={{
            duration: 3 + icon.delay,
            delay: icon.delay,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />
      ))}
    </div>
  );
}

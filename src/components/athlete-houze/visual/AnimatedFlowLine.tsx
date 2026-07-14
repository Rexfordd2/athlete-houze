"use client";

import { motion } from "framer-motion";

interface AnimatedFlowLineProps {
  direction?: "horizontal" | "vertical";
  className?: string;
  animated?: boolean;
}

export function AnimatedFlowLine({
  direction = "horizontal",
  className = "",
  animated = true,
}: AnimatedFlowLineProps) {
  const isHorizontal = direction === "horizontal";

  return (
    <div
      className={`relative flex items-center justify-center ${isHorizontal ? "h-px w-full min-w-[24px]" : "h-full min-h-[24px] w-px"} ${className}`}
      aria-hidden
    >
      <div
        className={`absolute bg-gradient-to-r from-transparent via-electric/40 to-transparent ${isHorizontal ? "inset-x-0 h-px" : "inset-y-0 w-px bg-gradient-to-b"}`}
      />
      {animated ? (
        <motion.div
          className={`absolute rounded-full bg-electric shadow-[0_0_12px_rgba(0,180,255,0.8)] ${isHorizontal ? "h-1.5 w-1.5" : "h-1.5 w-1.5"}`}
          animate={
            isHorizontal
              ? { left: ["0%", "100%"], opacity: [0, 1, 0] }
              : { top: ["0%", "100%"], opacity: [0, 1, 0] }
          }
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
          style={isHorizontal ? { top: "50%", transform: "translateY(-50%)" } : { left: "50%", transform: "translateX(-50%)" }}
        />
      ) : null}
    </div>
  );
}

interface FlowConnectorGridProps {
  nodeCount: number;
  activeIndex?: number;
}

export function FlowConnectorGrid({ nodeCount, activeIndex = 0 }: FlowConnectorGridProps) {
  return (
    <div className="hidden items-center gap-0 md:flex">
      {Array.from({ length: nodeCount - 1 }).map((_, i) => (
        <AnimatedFlowLine
          key={i}
          animated={i === activeIndex || i === activeIndex - 1}
          className="flex-1 opacity-70"
        />
      ))}
    </div>
  );
}

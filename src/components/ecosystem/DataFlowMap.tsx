"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/cn";
import {
  DATA_FLOW_EDGES,
  DATA_FLOW_NODES,
} from "@/lib/ecosystem/visual-map-data";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import type { DetailSelection } from "./DetailDrawer";

interface DataFlowMapProps {
  onSelect?: (selection: DetailSelection) => void;
  className?: string;
}

export function DataFlowMap({ onSelect, className }: DataFlowMapProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const reduced = useReducedMotion();

  const nodePositions = useMemo(() => {
    const count = DATA_FLOW_NODES.length;
    return DATA_FLOW_NODES.map((node, i) => ({
      id: node.id,
      x: ((i + 0.5) / count) * 100,
      y: 50,
    }));
  }, []);

  const posById = useMemo(
    () => Object.fromEntries(nodePositions.map((p) => [p.id, p])),
    [nodePositions],
  );

  return (
    <div className={cn("relative", className)}>
      <div className="relative min-h-[200px] w-full overflow-x-auto">
        <div className="relative min-w-[640px] px-4 py-8 sm:min-w-0">
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden
          >
            {DATA_FLOW_EDGES.map((edge) => {
              const from = posById[edge.from];
              const to = posById[edge.to];
              if (!from || !to) return null;
              const active =
                activeId === edge.from ||
                activeId === edge.to ||
                activeId === null;
              return (
                <motion.line
                  key={`${edge.from}-${edge.to}`}
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke="#00b4ff"
                  strokeWidth={active ? 0.5 : 0.25}
                  strokeOpacity={active ? 0.75 : 0.25}
                  strokeDasharray={reduced ? undefined : "1.5 1.5"}
                  animate={reduced ? undefined : { strokeDashoffset: [0, -5] }}
                  transition={
                    reduced ? undefined : { duration: 2, repeat: Infinity, ease: "linear" }
                  }
                />
              );
            })}
          </svg>

          <div className="relative flex items-center justify-between gap-1">
            {DATA_FLOW_NODES.map((node) => {
              const active = activeId === node.id;
              return (
                <button
                  key={node.id}
                  type="button"
                  className={cn(
                    "group relative z-10 flex max-w-[5.5rem] flex-1 flex-col items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60",
                  )}
                  onMouseEnter={() => setActiveId(node.id)}
                  onMouseLeave={() => setActiveId(null)}
                  onClick={() =>
                    onSelect?.({
                      type: "flow",
                      data: {
                        label: node.label,
                        summary: node.summary,
                        moduleIds: node.moduleIds,
                      },
                    })
                  }
                  aria-label={`${node.label}: ${node.summary}`}
                >
                  <motion.div
                    className={cn(
                      "flex h-11 w-11 items-center justify-center rounded-lg border-2 bg-graphite/90 transition-all sm:h-12 sm:w-12",
                      active
                        ? "border-electric/70 shadow-[0_0_18px_rgba(0,180,255,0.35)]"
                        : "border-white/15 group-hover:border-electric/40",
                    )}
                    animate={
                      active && !reduced
                        ? { boxShadow: ["0 0 8px rgba(0,180,255,0.2)", "0 0 20px rgba(0,180,255,0.45)", "0 0 8px rgba(0,180,255,0.2)"] }
                        : undefined
                    }
                    transition={
                      active && !reduced
                        ? { duration: 1.8, repeat: Infinity, ease: "easeInOut" }
                        : undefined
                    }
                  >
                    <span className="font-hud text-[9px] text-electric">
                      {node.label.split(" ")[0]?.slice(0, 3).toUpperCase()}
                    </span>
                  </motion.div>
                  <span
                    className={cn(
                      "text-center font-display text-[9px] leading-tight sm:text-[10px]",
                      active ? "text-white" : "text-muted",
                    )}
                  >
                    {node.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {activeId && (
        <p className="mt-3 text-center text-xs text-muted">
          {DATA_FLOW_NODES.find((n) => n.id === activeId)?.summary}
        </p>
      )}
    </div>
  );
}

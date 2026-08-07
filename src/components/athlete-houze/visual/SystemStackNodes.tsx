"use client";

import { motion } from "framer-motion";
import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import { getSystemModuleById } from "@/lib/athlete-houze/system-stack";
import { AnimatedFlowLine } from "./AnimatedFlowLine";
import { IconChevronRight } from "./icons";
import { staggerContainer, staggerItem } from "./motion-presets";
import { MVP_STACK_NODES } from "./visual-data";

interface SystemStackNodesProps {
  highlightIds?: string[];
  compact?: boolean;
  showConnectors?: boolean;
}

export function SystemStackNodes({
  highlightIds = [],
  compact = false,
  showConnectors = true,
}: SystemStackNodesProps) {
  return (
    <motion.div
      className="relative"
      variants={staggerContainer}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-40px" }}
    >
      <div
        className={
          compact
            ? "flex flex-wrap items-stretch justify-center gap-2"
            : "grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
        }
      >
        {MVP_STACK_NODES.map((node, index) => {
          const highlighted = highlightIds.includes(node.id);
          const mod = getSystemModuleById(node.id);
          const content = (
            <motion.div
              variants={staggerItem}
              className={`group relative overflow-hidden rounded-lg border p-4 transition duration-300 focus-within:ring-2 focus-within:ring-gold/50 ${
                highlighted
                  ? "border-electric/50 bg-graphite/80 shadow-[0_0_24px_rgba(0,180,255,0.15)]"
                  : "border-white/10 bg-graphite/50 hover:border-gold/30"
              } ${compact ? "min-w-[140px] flex-1" : ""}`}
              whileHover={{ y: -3 }}
            >
              <div
                className={`absolute inset-0 opacity-0 transition group-hover:opacity-100 ${highlighted ? "opacity-30" : ""}`}
                style={{
                  background: `radial-gradient(circle at top right, rgba(0,180,255,0.12), transparent 60%)`,
                }}
              />
              <p className="font-hud text-[10px] uppercase tracking-wider text-electric">
                {node.role}
              </p>
              <p className={`mt-1 font-display text-white ${compact ? "text-sm" : "text-base"}`}>
                {node.name}
              </p>
              {node.href ? (
                <span className="mt-2 inline-flex items-center gap-1 font-hud text-[9px] uppercase tracking-wider text-electric opacity-70 transition group-hover:opacity-100">
                  Open
                  <IconChevronRight className="h-3 w-3" />
                </span>
              ) : null}
              {showConnectors && index < MVP_STACK_NODES.length - 1 && compact ? (
                <div className="absolute -right-3 top-1/2 hidden -translate-y-1/2 md:block">
                  <AnimatedFlowLine className="w-6" />
                </div>
              ) : null}
            </motion.div>
          );

          if (node.href && mod) {
            return (
              <PrefetchSafeLink
                key={node.id}
                href={node.href}
                className="block"
                aria-label={`Open ${node.name}`}
              >
                {content}
              </PrefetchSafeLink>
            );
          }

          return <div key={node.id}>{content}</div>;
        })}
      </div>
    </motion.div>
  );
}

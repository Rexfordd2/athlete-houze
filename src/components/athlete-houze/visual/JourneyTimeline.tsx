"use client";

import { motion } from "framer-motion";
import { JOURNEY_MVP } from "./visual-data";
import { AnimatedFlowLine } from "./AnimatedFlowLine";
import { staggerContainer, staggerItem } from "./motion-presets";

export function JourneyTimeline() {
  return (
    <motion.div
      className="relative"
      variants={staggerContainer}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-20px" }}
    >
      <div className="flex flex-col gap-0 md:flex-row md:items-start md:gap-0">
        {JOURNEY_MVP.map((step, i) => (
          <motion.div
            key={step.id}
            variants={staggerItem}
            className="relative flex flex-1 flex-col items-center md:px-2"
          >
            <div className="flex w-full items-center md:flex-col">
              <motion.div
                className="relative z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-electric/50 bg-graphite font-display text-sm text-electric"
                whileHover={{ scale: 1.08 }}
              >
                {String(i + 1).padStart(2, "0")}
              </motion.div>
              {i < JOURNEY_MVP.length - 1 ? (
                <AnimatedFlowLine
                  direction="horizontal"
                  className="mx-2 hidden flex-1 md:flex"
                />
              ) : null}
            </div>
            <div className="mt-3 w-full text-center md:px-1">
              <p className="font-display text-sm text-white">{step.label}</p>
              <p className="mt-1 text-[10px] text-muted">{step.short}</p>
            </div>
            {i < JOURNEY_MVP.length - 1 ? (
              <AnimatedFlowLine direction="vertical" className="my-2 h-8 md:hidden" />
            ) : null}
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}

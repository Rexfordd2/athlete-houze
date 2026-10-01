"use client";

import { motion, useReducedMotion } from "framer-motion";
import { FlowIcon, IconGraph } from "./icons";
import { LANDING_FLOW } from "./visual-data";
import { AnimatedFlowLine } from "./AnimatedFlowLine";
import { fadeUp, staggerContainer, staggerItem } from "./motion-presets";

export function AnimatedHeroSystem() {
  const reduced = useReducedMotion();

  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-graphite/40 p-6 md:p-10">
      <div className="pointer-events-none absolute inset-0 grid-overlay opacity-40" />

      <motion.div
        className="relative flex flex-col items-center gap-8 md:flex-row md:justify-between"
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
      >
        <motion.div variants={fadeUp} className="flex-1 text-center md:text-left">
          <div className="inline-flex items-center gap-2 rounded-full border border-electric/30 bg-electric/10 px-3 py-1">
            <IconGraph className="text-electric" />
            <span className="font-hud text-[10px] uppercase tracking-wider text-electric">
              One system · Live mockup
            </span>
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-3 md:justify-start">
            {LANDING_FLOW.map((step, i) => (
              <motion.div
                key={step.id}
                variants={staggerItem}
                className="flex items-center gap-2"
              >
                <div className="flex flex-col items-center gap-1">
                  <motion.div
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-graphite/80 text-gold"
                    animate={
                      reduced
                        ? undefined
                        : { boxShadow: ["0 0 0 rgba(0,180,255,0)", "0 0 16px rgba(0,180,255,0.4)", "0 0 0 rgba(0,180,255,0)"] }
                    }
                    transition={{ duration: 2.5, delay: i * 0.4, repeat: Infinity }}
                  >
                    <FlowIcon name={step.icon} />
                  </motion.div>
                  <span className="font-hud text-[10px] uppercase tracking-wider text-muted">
                    {step.label}
                  </span>
                </div>
                {i < LANDING_FLOW.length - 1 ? (
                  <AnimatedFlowLine className="hidden w-8 sm:block" animated={!reduced} />
                ) : null}
              </motion.div>
            ))}
          </div>
        </motion.div>

        <motion.div variants={fadeUp} className="relative w-full max-w-xs">
          <SystemPulsePreview reduced={!!reduced} />
        </motion.div>
      </motion.div>
    </div>
  );
}

function SystemPulsePreview({ reduced }: { reduced: boolean }) {
  const nodes = ["Graph", "Momentum", "Autopilot", "Passport"];

  return (
    <div className="rounded-xl border border-gold/20 bg-carbon/80 p-4 shadow-[0_0_40px_rgba(201,169,98,0.1)]">
      <p className="font-hud text-[10px] uppercase tracking-wider text-gold">System pulse</p>
      <div className="mt-4 space-y-3">
        {nodes.map((node, i) => (
          <motion.div
            key={node}
            className="flex items-center gap-3 rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2"
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.4 + i * 0.15 }}
          >
            <motion.div
              className="h-2 w-2 rounded-full bg-electric"
              animate={reduced ? undefined : { opacity: [0.4, 1, 0.4] }}
              transition={{ duration: 1.8, delay: i * 0.3, repeat: Infinity }}
            />
            <span className="text-sm text-white/90">{node}</span>
            <motion.div
              className="ml-auto h-1 flex-1 max-w-[80px] rounded-full bg-white/10"
            >
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-gold to-electric"
                initial={{ width: "0%" }}
                animate={{ width: `${55 + i * 12}%` }}
                transition={{ delay: 0.6 + i * 0.2, duration: 0.8 }}
              />
            </motion.div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

const UNLOCK_STEPS = [
  { label: "Train", signal: "Session logged" },
  { label: "Prove", signal: "Proof captured" },
  { label: "Get Seen", signal: "Visibility up" },
  { label: "Unlock", signal: "Opportunity-ready" },
] as const;

interface OpportunityUnlockVisualProps {
  /** Product landing — hide documentation-style disclaimers */
  productMode?: boolean;
}

export function OpportunityUnlockVisual({ productMode = false }: OpportunityUnlockVisualProps) {
  const reduced = useReducedMotion();

  return (
    <div>
      {!productMode ? (
        <p className="mb-3 text-center font-hud text-[9px] uppercase tracking-wider text-muted">
          Momentum signals · sample mock · not yet proven
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {UNLOCK_STEPS.map((step, i) => (
          <motion.div
            key={step.label}
            className="relative overflow-hidden rounded-lg border border-white/10 bg-graphite/60 p-4 text-center"
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.1 }}
            whileHover={{ y: -4 }}
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-electric/30 bg-electric/5 font-hud text-[9px] uppercase tracking-wider text-electric">
              {i + 1}
            </div>
            <p className="mt-2 font-hud text-[10px] uppercase tracking-wider text-gold">
              {step.label}
            </p>
            <p className="mt-1 text-[10px] text-muted">{step.signal}</p>
            {!reduced ? (
              <motion.div
                className="absolute bottom-0 left-0 h-0.5 bg-electric/60"
                initial={{ width: "0%" }}
                whileInView={{ width: "100%" }}
                viewport={{ once: true }}
                transition={{ delay: 0.3 + i * 0.15, duration: 0.6 }}
              />
            ) : null}
          </motion.div>
        ))}
      </div>
    </div>
  );
}

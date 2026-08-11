"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  CRM_METRICS,
  CRM_SEGMENTS,
  NOT_YET_PROVEN_LABEL,
  WAITLIST_EVENT_WORKFLOW,
} from "@/lib/athlete-houze";
import { ExpandableDetailPanel, LearnMoreButton } from "./ExpandableDetailPanel";
import { CRM_PIPELINE_STAGES, STAKEHOLDER_ORBIT } from "./visual-data";
import { staggerContainer, staggerItem } from "./motion-presets";

export function CrmPipelineVisual() {
  const [showWorkflow, setShowWorkflow] = useState(false);
  const [activeSegment, setActiveSegment] = useState<string | null>(null);
  const [activeOrbitId, setActiveOrbitId] = useState<string | null>(null);
  const [activeStageIndex, setActiveStageIndex] = useState(0);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) return;
    const interval = setInterval(() => {
      setActiveStageIndex((i) => (i + 1) % CRM_PIPELINE_STAGES.length);
    }, 2800);
    return () => clearInterval(interval);
  }, [reduced]);

  return (
    <div className="-mt-2 space-y-8">
      <section className="overflow-hidden rounded-2xl border border-white/10 bg-graphite/80 p-4 md:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          <div className="flex-1">
            <StakeholderOrbitVisual
              large
              activeOrbitId={activeOrbitId}
              onSelectOrbit={setActiveOrbitId}
              activeStageIndex={activeStageIndex}
            />
          </div>
          <div className="flex-1">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="font-hud text-[10px] uppercase tracking-wider text-gold">
                  Stakeholder pipeline · mock
                </p>
                <h3 className="mt-1 font-display text-lg text-white">Lead pipeline</h3>
              </div>
              <LearnMoreButton onClick={() => setShowWorkflow(true)} label="Event intake" />
            </div>

            <motion.div
              className="mt-4 grid gap-2 sm:grid-cols-5"
              variants={staggerContainer}
              initial="hidden"
              animate="visible"
            >
              {CRM_PIPELINE_STAGES.map((stage, i) => {
                const isActive = i === activeStageIndex;
                return (
                  <motion.div key={stage.id} variants={staggerItem} className="relative">
                    <div
                      className={`rounded-xl border p-3 text-center transition ${
                        isActive
                          ? "border-electric/40 bg-electric/10 shadow-[0_0_16px_rgba(0,180,255,0.12)]"
                          : "border-white/10 bg-graphite/60 hover:border-electric/30"
                      }`}
                    >
                      <p className="font-hud text-[9px] uppercase tracking-wider text-electric">
                        {stage.label}
                      </p>
                      <p className="mt-2 font-display text-lg text-white/40">{stage.count}</p>
                      <p className="mt-1 text-[8px] text-muted">Sample · not yet proven</p>
                    </div>
                    {i < CRM_PIPELINE_STAGES.length - 1 && !reduced ? (
                      <motion.div
                        className="absolute -right-1 top-1/2 hidden h-px w-2 -translate-y-1/2 bg-electric/40 sm:block"
                        animate={{ opacity: isActive ? [0.5, 1, 0.5] : 0.25 }}
                        transition={{ duration: 1.2, repeat: Infinity }}
                      />
                    ) : null}
                  </motion.div>
                );
              })}
            </motion.div>
          </div>
        </div>
      </section>

      <section>
        <p className="font-hud text-[10px] uppercase tracking-wider text-gold">Proof metrics</p>
        <p className="mt-1 text-xs text-muted">Placeholders — evidenced only when manually recorded.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {CRM_METRICS.slice(0, 4).map((metric, i) => (
            <motion.div
              key={metric.id}
              className="rounded-xl border border-white/10 bg-graphite/50 p-4"
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.08 }}
            >
              <p className="font-hud text-[10px] uppercase tracking-wider text-muted">{metric.label}</p>
              <p className="mt-2 font-display text-sm italic text-white/50">{NOT_YET_PROVEN_LABEL}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section>
        <p className="font-hud text-[10px] uppercase tracking-wider text-gold">
          Partner interest cards · mock
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {CRM_SEGMENTS.slice(0, 6).map((segment, i) => {
            const selected = activeSegment === segment.id;
            return (
              <motion.button
                key={segment.id}
                type="button"
                onClick={() => setActiveSegment(selected ? null : segment.id)}
                className={`rounded-lg border p-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 ${
                  selected
                    ? "border-gold/40 bg-gold/10"
                    : "border-white/10 bg-graphite/40 hover:border-gold/30"
                }`}
                aria-expanded={selected}
                aria-label={`Inspect stakeholder segment: ${segment.label}`}
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05 }}
              >
                <p className="font-display text-sm text-white">{segment.label}</p>
                <p className="mt-1 text-[10px] text-muted line-clamp-2">
                  {selected ? segment.description : `${segment.description.slice(0, 60)}…`}
                </p>
                <span className="mt-2 inline-block font-hud text-[9px] uppercase tracking-wider text-electric">
                  {selected ? "Expanded" : "Inspect →"}
                </span>
              </motion.button>
            );
          })}
        </div>
      </section>

      <ExpandableDetailPanel
        open={showWorkflow}
        onClose={() => setShowWorkflow(false)}
        title={WAITLIST_EVENT_WORKFLOW.title}
      >
        <ol className="list-decimal space-y-2 pl-5">
          {WAITLIST_EVENT_WORKFLOW.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className="mt-4 text-xs text-amber-200/80">{WAITLIST_EVENT_WORKFLOW.note}</p>
      </ExpandableDetailPanel>
    </div>
  );
}

interface StakeholderOrbitVisualProps {
  large?: boolean;
  activeOrbitId?: string | null;
  onSelectOrbit?: (id: string | null) => void;
  activeStageIndex?: number;
}

function StakeholderOrbitVisual({
  large = false,
  activeOrbitId = null,
  onSelectOrbit,
  activeStageIndex = 0,
}: StakeholderOrbitVisualProps) {
  const reduced = useReducedMotion();
  const center = large ? 160 : 120;
  const orbitRadius = large ? 120 : 90;
  const size = center * 2;

  return (
    <div className="relative mx-auto flex justify-center py-1">
      <p className="absolute left-0 top-0 font-hud text-[9px] uppercase tracking-wider text-muted">
        Click a segment to inspect
      </p>
      <div className="relative mt-5" style={{ width: size, height: size }}>
        <div
          className={`absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-gold/40 bg-gold/10 ${
            large ? "h-28 w-28" : "h-20 w-20"
          }`}
        >
          <span className="text-center font-hud text-[10px] uppercase tracking-wider text-gold">
            Demand
            <br />
            CRM
          </span>
        </div>

        {STAKEHOLDER_ORBIT.map((node, i) => {
          const rad = (node.angle * Math.PI) / 180;
          const nodeSize =
            node.size === "lg"
              ? large
                ? 64
                : 56
              : node.size === "md"
                ? large
                  ? 56
                  : 48
                : large
                  ? 48
                  : 40;
          const x = center + orbitRadius * Math.cos(rad) - nodeSize / 2;
          const y = center + orbitRadius * Math.sin(rad) - nodeSize / 2;
          const selected = activeOrbitId === node.id;

          return (
            <motion.button
              key={node.id}
              type="button"
              onClick={() => onSelectOrbit?.(selected ? null : node.id)}
              className={`absolute flex flex-col items-center justify-center rounded-full border text-center transition focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60 ${
                selected
                  ? "border-electric/50 bg-electric/15 ring-2 ring-electric/30"
                  : "border-white/10 bg-graphite/80 hover:border-gold/30"
              }`}
              style={{ width: nodeSize, height: nodeSize, left: x, top: y }}
              initial={{ opacity: 0, scale: 0 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.2 + i * 0.1 }}
              aria-pressed={selected}
              aria-label={`Inspect stakeholder segment: ${node.label}`}
            >
              <span className="font-hud text-[8px] uppercase tracking-wider text-muted">
                {node.label}
              </span>
              {selected ? (
                <span className="mt-0.5 font-hud text-[7px] uppercase text-electric">Open</span>
              ) : null}
            </motion.button>
          );
        })}

        <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
          {STAKEHOLDER_ORBIT.map((node, i) => {
            const rad = (node.angle * Math.PI) / 180;
            const x2 = center + orbitRadius * Math.cos(rad);
            const y2 = center + orbitRadius * Math.sin(rad);
            const signalActive = i === activeStageIndex % STAKEHOLDER_ORBIT.length;
            return (
              <motion.line
                key={node.id}
                x1={center}
                y1={center}
                x2={x2}
                y2={y2}
                stroke="rgba(0,180,255,0.35)"
                strokeWidth={signalActive ? 1.5 : 1}
                animate={
                  reduced
                    ? undefined
                    : { strokeOpacity: signalActive ? [0.3, 0.9, 0.3] : [0.1, 0.25, 0.1] }
                }
                transition={{ duration: 2, delay: i * 0.15, repeat: Infinity }}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export { StakeholderOrbitVisual as StakeholderOrbit };

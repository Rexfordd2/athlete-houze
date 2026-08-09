"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  CONFIDENCE_SCORE_LEGEND,
  DEMO_ATHLETE_PASSPORT,
  DEMO_RECRUITER_TARGETS,
  HUMAN_REVIEW_DRAFT_LABEL,
  RECRUITER_MAP_SAFETY_COPY,
} from "@/lib/athlete-houze";
import { cn } from "@/lib/cn";
import { AnimatedFlowLine } from "./AnimatedFlowLine";
import { ExpandableDetailPanel, InspectButton, LearnMoreButton } from "./ExpandableDetailPanel";
import { staggerContainer, staggerItem } from "./motion-presets";

const TIER_CONFIG = {
  strong: { label: "Strong fit", color: "#10b981", width: 92 },
  moderate: { label: "Moderate fit", color: "#f0d78c", width: 68 },
  explore: { label: "Explore", color: "#a0a4ad", width: 45 },
} as const;

export function RecruiterBoard() {
  const [selectedId, setSelectedId] = useState<string>(DEMO_RECRUITER_TARGETS[0]?.id ?? "");
  const [detailOpen, setDetailOpen] = useState(false);
  const [showLegend, setShowLegend] = useState(false);
  const selected = DEMO_RECRUITER_TARGETS.find((t) => t.id === selectedId);

  return (
    <div className="-mt-2 space-y-6">
      <div className="grid gap-4 lg:grid-cols-2">
        <PassportToRecruiterFlow />
        {selected ? (
          <SelectedSchoolPreview
            target={selected}
            onInspect={() => setDetailOpen(true)}
          />
        ) : null}
      </div>

      <RecruiterTimeline activeWeek={1} compact />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-hud text-[10px] uppercase tracking-wider text-gold">
            Football-first · Fictional schools · draft-only
          </p>
          <h3 className="mt-1 font-display text-xl text-white">Target board</h3>
        </div>
        <LearnMoreButton onClick={() => setShowLegend(true)} label="Confidence guide" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {DEMO_RECRUITER_TARGETS.map((target) => {
          const tier = TIER_CONFIG[target.fitTier];
          const isSelected = selectedId === target.id;

          return (
            <motion.button
              key={target.id}
              type="button"
              onClick={() => {
                setSelectedId(target.id);
                setDetailOpen(true);
              }}
              className={cn(
                "group relative overflow-hidden rounded-xl border p-5 text-left transition duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60",
                isSelected
                  ? "border-electric/50 bg-graphite/80 shadow-[0_0_32px_rgba(0,180,255,0.12)] ring-1 ring-electric/30"
                  : "border-white/10 bg-graphite/50 hover:-translate-y-1 hover:border-gold/30",
              )}
              aria-pressed={isSelected}
              aria-label={`Inspect target school: ${target.institutionName}`}
              layout
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-display text-lg text-white">{target.institutionName}</h4>
                  <p className="text-xs text-muted">
                    {target.division} · {target.conference}
                  </p>
                </div>
                <ConfidenceBadge score={target.confidenceScore} />
              </div>

              <div className="mt-4">
                <div className="flex justify-between text-[10px] uppercase tracking-wider text-muted">
                  <span>{tier.label}</span>
                  <span>{target.confidenceScore}% · mock</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: tier.color }}
                    initial={{ width: 0 }}
                    animate={{ width: `${tier.width}%` }}
                    transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {target.positionNeeds.map((need) => (
                  <span
                    key={need}
                    className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-muted"
                  >
                    {need}
                  </span>
                ))}
              </div>

              <div
                className={cn(
                  "mt-4 rounded-lg border px-3 py-2 transition",
                  isSelected ? "border-electric/30 bg-electric/10" : "border-electric/20 bg-electric/5",
                )}
              >
                <p className="font-hud text-[10px] uppercase tracking-wider text-electric">
                  {target.followUpStatus.replace("-", " ")}
                </p>
                <p className="mt-1 text-xs text-muted line-clamp-2">{target.outreachTask}</p>
              </div>

              <InspectButton className="mt-3" label={isSelected ? "Selected · details open" : "Inspect school"} />
            </motion.button>
          );
        })}
      </div>

      <ExpandableDetailPanel
        open={showLegend}
        onClose={() => setShowLegend(false)}
        title="Confidence score guide"
      >
        <p className="mb-4 text-xs">{RECRUITER_MAP_SAFETY_COPY}</p>
        <ul className="space-y-3">
          {CONFIDENCE_SCORE_LEGEND.map((item) => (
            <li key={item.range}>
              <span className="text-gold">{item.range}</span> — {item.meaning}
            </li>
          ))}
        </ul>
      </ExpandableDetailPanel>

      <ExpandableDetailPanel
        open={detailOpen && !!selected}
        onClose={() => setDetailOpen(false)}
        title={selected?.institutionName ?? "School detail"}
      >
        {selected ? (
          <div className="space-y-4">
            <p>
              <span className="text-white/80">Position needs:</span>{" "}
              {selected.positionNeeds.join(", ")}
            </p>
            <p>
              <span className="text-white/80">Public contact types:</span>{" "}
              {selected.publicContactTypes.join("; ")}
            </p>
            <p>
              <span className="text-white/80">Source:</span> {selected.sourceType}
            </p>
            <p className="font-mono text-[10px] text-white/50">{selected.sourceUrl}</p>
            <p>
              <span className="text-white/80">Consent:</span> {selected.consentStatus}
            </p>
            <p className="text-amber-200/80">{HUMAN_REVIEW_DRAFT_LABEL}</p>
          </div>
        ) : null}
      </ExpandableDetailPanel>
    </div>
  );
}

function SelectedSchoolPreview({
  target,
  onInspect,
}: {
  target: (typeof DEMO_RECRUITER_TARGETS)[number];
  onInspect: () => void;
}) {
  const tier = TIER_CONFIG[target.fitTier];

  return (
    <div className="rounded-xl border border-electric/40 bg-graphite/60 p-4 ring-1 ring-electric/20">
      <p className="font-hud text-[10px] uppercase tracking-wider text-electric">
        Selected target · draft-only
      </p>
      <h4 className="mt-2 font-display text-lg text-white">{target.institutionName}</h4>
      <p className="text-xs text-muted">
        {target.division} · {tier.label} · {target.confidenceScore}% conf · mock
      </p>
      <p className="mt-3 text-xs text-muted line-clamp-2">{target.outreachTask}</p>
      <button
        type="button"
        onClick={onInspect}
        className="mt-4 inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-electric/30 bg-electric/10 px-4 py-2 font-hud text-[10px] uppercase tracking-wider text-electric transition hover:bg-electric/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60"
      >
        Inspect school details
      </button>
    </div>
  );
}

function PassportToRecruiterFlow() {
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  const steps = [
    { label: "Passport", detail: DEMO_ATHLETE_PASSPORT.displayName },
    { label: "Fit tiers", detail: "School match scored" },
    { label: "Recruiting Board", detail: "Outreach draft queued" },
  ];

  useEffect(() => {
    if (reduced) return;
    const interval = setInterval(() => setStep((s) => (s + 1) % steps.length), 2800);
    return () => clearInterval(interval);
  }, [reduced, steps.length]);

  return (
    <div
      className="rounded-xl border border-white/10 bg-graphite/40 p-4"
      aria-label="Flow from Athlete Passport to Recruiting Board"
    >
      <p className="font-hud text-[10px] uppercase tracking-wider text-gold">
        Passport → Recruiting Board · explanatory flow
      </p>
      <div className="mt-3 flex items-center gap-1 overflow-x-auto pb-1">
        {steps.map((s, i) => (
          <div key={s.label} className="flex items-center">
            <motion.div
              className={cn(
                "rounded-lg border px-3 py-2 text-center",
                i === step ? "border-electric/50 bg-electric/10" : "border-white/10 bg-carbon/60",
              )}
              animate={i === step && !reduced ? { scale: [1, 1.03, 1] } : undefined}
              transition={{ duration: 0.4 }}
            >
              <p className="font-hud text-[9px] uppercase tracking-wider text-electric">{s.label}</p>
              <p className="mt-0.5 text-[10px] text-muted">{s.detail}</p>
            </motion.div>
            {i < steps.length - 1 ? (
              <AnimatedFlowLine animated={i === step} className="w-6" />
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function ConfidenceBadge({ score }: { score: number }) {
  const color = score >= 80 ? "#10b981" : score >= 60 ? "#f0d78c" : "#a0a4ad";

  return (
    <div
      className="flex h-12 w-12 flex-col items-center justify-center rounded-full border"
      style={{ borderColor: `${color}40`, background: `${color}15` }}
    >
      <span className="font-display text-sm" style={{ color }}>
        {score}
      </span>
      <span className="text-[8px] uppercase text-muted">conf</span>
    </div>
  );
}

function RecruiterTimeline({
  activeWeek = 1,
  compact = false,
}: {
  activeWeek?: number;
  compact?: boolean;
}) {
  const reduced = useReducedMotion();
  const events = [
    { week: "W1", label: "Fit research", status: "done" as const },
    { week: "W2", label: "Draft intro", status: "active" as const },
    { week: "W3", label: "Human review", status: "pending" as const },
    { week: "W4", label: "Follow-up", status: "pending" as const },
  ];

  return (
    <motion.div
      className={cn(
        "rounded-xl border border-white/10 bg-graphite/40",
        compact ? "p-3" : "p-5",
      )}
      variants={staggerContainer}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true }}
    >
      <p className="font-hud text-[10px] uppercase tracking-wider text-gold">
        Follow-up timeline · draft-only
      </p>
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        {events.map((event, i) => (
          <motion.div
            key={event.week}
            variants={staggerItem}
            className="flex min-w-[80px] flex-1 flex-col items-center gap-1.5"
          >
            <motion.div
              className={cn(
                "flex items-center justify-center rounded-full border font-hud text-xs",
                compact ? "h-8 w-8" : "h-10 w-10",
                event.status === "done" && "border-emerald/50 bg-emerald/10 text-emerald",
                event.status === "active" && "border-electric/50 bg-electric/10 text-electric",
                event.status === "pending" && "border-white/10 text-muted",
              )}
              animate={
                !reduced && i === activeWeek && event.status === "active"
                  ? { scale: [1, 1.08, 1] }
                  : undefined
              }
              transition={{ duration: 1.5, repeat: Infinity }}
            >
              {event.week}
            </motion.div>
            <span className="text-center text-[9px] text-muted">{event.label}</span>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}

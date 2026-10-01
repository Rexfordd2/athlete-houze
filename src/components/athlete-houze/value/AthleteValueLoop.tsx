"use client";

import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import {
  AthleteDemoInputPanel,
  CopyableOutputCard,
  ReadinessLabelBadge,
  WhatYouCanDoToday,
} from "@/components/athlete-houze/value";
import { MomentumRing } from "@/components/athlete-houze/visual";
import { staggerContainer, staggerItem } from "@/components/athlete-houze/visual/motion-presets";
import {
  computeAthletePassportReadiness,
  computeMomentumSnapshot,
  computeProofAssetGaps,
  createCoachOutreachDraft,
  createRecruiterTargetBoard,
  createSevenDayAutopilotPlan,
} from "@/lib/athlete-houze/value/compute-athlete-readiness";
import {
  coachOutreachDraftText,
  parentCoachSummaryText,
  sevenDayPlanText,
  targetBoardStarterText,
} from "@/lib/athlete-houze/value/copyable-outputs";
import {
  EMPTY_DEMO_ATHLETE_INPUT,
  getAthleteDisplayName,
} from "@/lib/athlete-houze/value/demo-athlete-input";
import {
  FOOTBALL_OPPORTUNITY_GRAPH_DISCLAIMER,
  FOOTBALL_OPPORTUNITY_PREVIEW,
  OPPORTUNITY_LEVEL_FILTERS,
} from "@/lib/athlete-houze/football-opportunity-graph";
import { cn } from "@/lib/cn";

const STEPS = [
  { id: "input", label: "Athlete info" },
  { id: "graph", label: "Athlete Graph" },
  { id: "momentum", label: "Momentum" },
  { id: "autopilot", label: "7-day plan" },
  { id: "passport", label: "Passport" },
  { id: "recruiter", label: "Recruiting Board" },
  { id: "football-graph", label: "Opportunity Graph" },
  { id: "outreach", label: "Outreach draft" },
  { id: "summary", label: "Parent summary" },
] as const;

type StepId = (typeof STEPS)[number]["id"];

export function AthleteValueLoop() {
  const [input, setInput] = useState(EMPTY_DEMO_ATHLETE_INPUT);
  const [step, setStep] = useState<StepId>("input");

  const momentum = useMemo(() => computeMomentumSnapshot(input), [input]);
  const passport = useMemo(() => computeAthletePassportReadiness(input), [input]);
  const board = useMemo(() => createRecruiterTargetBoard(input), [input]);
  const plan = useMemo(() => createSevenDayAutopilotPlan(input), [input]);
  const draft = useMemo(() => createCoachOutreachDraft(input), [input]);
  const gaps = useMemo(() => computeProofAssetGaps(input).filter((g) => !g.present), [input]);

  const displayName = getAthleteDisplayName(input);
  const stepIndex = STEPS.findIndex((s) => s.id === step);

  const goNext = () => {
    const next = STEPS[stepIndex + 1];
    if (next) setStep(next.id);
  };

  const goPrev = () => {
    const prev = STEPS[stepIndex - 1];
    if (prev) setStep(prev.id);
  };

  return (
    <section id="athlete-loop" className="scroll-mt-24 space-y-6">
      <div className="rounded-2xl border border-gold/20 bg-graphite/80 p-4 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-hud text-[10px] uppercase tracking-[0.25em] text-gold">
              Try the athlete loop
            </p>
            <h2 className="mt-2 font-display text-xl text-white md:text-2xl">
              Put in a few details. See what to do next.
            </h2>
            <p className="mt-1 text-sm text-muted">Momentum, not magic. No guarantees.</p>
          </div>
          <ReadinessLabelBadge label="usable-now" />
        </div>

        <div className="mt-5 flex gap-1 overflow-x-auto pb-2">
          {STEPS.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={cn(
                "min-h-[44px] shrink-0 rounded-lg border px-3 py-2 font-hud text-[9px] uppercase tracking-wider transition focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
                step === s.id
                  ? "border-gold/40 bg-gold/10 text-gold"
                  : "border-white/10 text-muted hover:border-white/20",
              )}
              aria-current={step === s.id ? "step" : undefined}
            >
              {i + 1}. {s.label}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="mt-5"
          >
            {step === "input" ? (
              <AthleteDemoInputPanel value={input} onChange={setInput} compact />
            ) : null}

            {step === "graph" ? (
              <StepCard title="Athlete Graph snapshot" label="guided-demo">
                <p className="text-sm text-white">
                  {displayName} · {input.position || "position TBD"} · {input.sport}
                </p>
                <p className="mt-2 text-xs text-muted">
                  Goal: {input.primaryGoal || "Add a primary goal"}
                </p>
                <p className="mt-2 text-xs text-muted">
                  Proof gaps flagged: {gaps.length} · Training: {input.trainingConsistency}
                </p>
                <p className="mt-3 text-[10px] text-amber-200/80">
                  Guided demo — synthetic graph from your inputs, not live data.
                </p>
              </StepCard>
            ) : null}

            {step === "momentum" ? (
              <StepCard title="Momentum scores" label="guided-demo">
                <div className="flex flex-col items-center gap-4 sm:flex-row">
                  <MomentumRing score={momentum.overall} size={120} />
                  <ul className="flex-1 space-y-2 text-sm">
                    <li>Performance: {momentum.performance.score} — {momentum.performance.signal}</li>
                    <li>Content: {momentum.content.score} — {momentum.content.signal}</li>
                    <li>Recruiting: {momentum.recruiting.score} — {momentum.recruiting.signal}</li>
                    <li>Opportunity: {momentum.opportunity.score} — {momentum.opportunity.signal}</li>
                  </ul>
                </div>
                <p className="mt-3 text-[10px] text-muted">{momentum.disclaimer}</p>
              </StepCard>
            ) : null}

            {step === "autopilot" ? (
              <StepCard title="7-day Autopilot plan" label="usable-now">
                <ul className="space-y-2">
                  {plan.map((day) => (
                    <li key={day.day} className="rounded-lg border border-white/10 p-3 text-sm">
                      <span className="text-gold">Day {day.day}:</span> {day.title} — {day.action}
                    </li>
                  ))}
                </ul>
                <CopyableOutputCard
                  label="Copy plan"
                  content={sevenDayPlanText(input)}
                  disclaimer="Draft-only · human review"
                  className="mt-4"
                />
              </StepCard>
            ) : null}

            {step === "passport" ? (
              <StepCard title="Passport preview" label="usable-now">
                <p className="font-display text-lg text-white">
                  {displayName} — readiness {passport.score}/100
                </p>
                <ul className="mt-3 space-y-1 text-xs text-muted">
                  {passport.gaps.slice(0, 4).map((g) => (
                    <li key={g}>• Gap: {g}</li>
                  ))}
                </ul>
                <PrefetchSafeLink
                  href="/dashboard/passport"
                  className="mt-4 inline-flex min-h-[44px] items-center rounded-lg border border-electric/30 bg-electric/10 px-4 py-2 font-hud text-[10px] uppercase tracking-wider text-electric"
                >
                  Open full passport builder →
                </PrefetchSafeLink>
              </StepCard>
            ) : null}

            {step === "recruiter" ? (
              <StepCard title="Recruiting Board starter" label="guided-demo">
                <p className="text-sm">Suggested level: {board.suggestedLevel}</p>
                <p className="mt-2 text-xs text-muted">
                  Demo sample: {board.tiers[1]?.tier}: {board.tiers[1]?.schools[0]?.name}{" "}
                  (fictional — not live beta)
                </p>
                <PrefetchSafeLink
                  href="/dashboard/recruiting-board"
                  className="mt-4 inline-flex min-h-[44px] items-center rounded-lg border border-electric/30 bg-electric/10 px-4 py-2 font-hud text-[10px] uppercase tracking-wider text-electric"
                >
                  Open Recruiting Board →
                </PrefetchSafeLink>
              </StepCard>
            ) : null}

            {step === "football-graph" ? (
              <StepCard title="Football Opportunity Graph" label="guided-demo">
                <p className="text-xs text-muted">{FOOTBALL_OPPORTUNITY_GRAPH_DISCLAIMER}</p>
                <ul className="mt-3 space-y-2">
                  {FOOTBALL_OPPORTUNITY_PREVIEW.slice(0, 4).map((row) => (
                    <li key={row.id} className="rounded-lg border border-white/10 p-3 text-sm">
                      <p className="text-white">{row.organizationName}</p>
                      <p className="text-[10px] text-muted">
                        {OPPORTUNITY_LEVEL_FILTERS.find((f) => f.id === row.opportunityLevel)?.label} ·{" "}
                        {row.confidenceLabel} confidence
                      </p>
                    </li>
                  ))}
                </ul>
                <PrefetchSafeLink
                  href="/demo/contact-tools"
                  className="mt-4 inline-flex min-h-[44px] items-center rounded-lg border border-electric/30 bg-electric/10 px-4 py-2 font-hud text-[10px] uppercase tracking-wider text-electric"
                >
                  Explore Demo contact tools →
                </PrefetchSafeLink>
              </StepCard>
            ) : null}

            {step === "outreach" ? (
              <StepCard title="Coach outreach draft" label="usable-now">
                <p className="text-sm text-white">Subject: {draft.subject}</p>
                <pre className="mt-3 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg border border-white/10 bg-carbon/60 p-3 font-mono text-[10px] text-muted">
                  {draft.body}
                </pre>
                <CopyableOutputCard
                  label="Copy outreach draft"
                  content={coachOutreachDraftText(input)}
                  disclaimer={draft.disclaimer}
                  className="mt-4"
                />
              </StepCard>
            ) : null}

            {step === "summary" ? (
              <StepCard title="Parent/coach summary" label="usable-now">
                <CopyableOutputCard
                  label="Copy parent/coach summary"
                  content={parentCoachSummaryText(input)}
                  disclaimer="Draft-only · no outcome guarantees"
                />
              </StepCard>
            ) : null}
          </motion.div>
        </AnimatePresence>

        <div className="mt-5 flex flex-wrap justify-between gap-3 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={goPrev}
            disabled={stepIndex === 0}
            className="min-h-[44px] rounded-lg border border-white/10 px-4 py-2 font-hud text-[10px] uppercase tracking-wider text-muted disabled:opacity-40"
          >
            ← Back
          </button>
          <button
            type="button"
            onClick={goNext}
            disabled={stepIndex >= STEPS.length - 1}
            className="min-h-[44px] rounded-lg bg-gradient-to-r from-gold to-gold-dark px-5 py-2 font-hud text-[10px] uppercase tracking-wider text-carbon disabled:opacity-40"
          >
            Next step →
          </button>
        </div>
      </div>

      <motion.div
        className="grid gap-3 sm:grid-cols-2"
        variants={staggerContainer}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true }}
      >
        <motion.div variants={staggerItem}>
          <CopyableOutputCard
            label="Parent/coach summary"
            content={parentCoachSummaryText(input)}
            disclaimer="Draft-only"
          />
        </motion.div>
        <motion.div variants={staggerItem}>
          <CopyableOutputCard
            label="Target board starter"
            content={targetBoardStarterText(input)}
            disclaimer="Fictional sample schools"
          />
        </motion.div>
      </motion.div>

      <WhatYouCanDoToday />
    </section>
  );
}

function StepCard({
  title,
  label,
  children,
}: {
  title: string;
  label: "usable-now" | "guided-demo";
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-graphite/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-lg text-white">{title}</h3>
        <ReadinessLabelBadge label={label} />
      </div>
      <div className="mt-4">{children}</div>
    </div>
  );
}

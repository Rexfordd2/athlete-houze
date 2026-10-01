"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AthleteDemoInputPanel,
  CopyableOutputCard,
  ReadinessLabelBadge,
  WhatYouCanDoToday,
} from "@/components/athlete-houze/value";
import { MomentumRing, MomentumBars } from "@/components/athlete-houze/visual";
import { ExpandableDetailPanel, LearnMoreButton } from "@/components/athlete-houze/visual";
import { staggerContainer, staggerItem } from "@/components/athlete-houze/visual/motion-presets";
import {
  computeAthletePassportReadiness,
  computeMomentumSnapshot,
  computeProofAssetGaps,
  computeRecruitingReadiness,
  computeSponsorReadiness,
  createParentCoachSummary,
  createSevenDayAutopilotPlan,
} from "@/lib/athlete-houze/value/compute-athlete-readiness";
import {
  downloadTextFile,
  parentCoachSummaryText,
  proofChecklistText,
  sevenDayPlanText,
} from "@/lib/athlete-houze/value/copyable-outputs";
import {
  EMPTY_DEMO_ATHLETE_INPUT,
  getAthleteDisplayName,
} from "@/lib/athlete-houze/value/demo-athlete-input";
import { cn } from "@/lib/cn";

export function PassportValueExperience() {
  const [input, setInput] = useState(EMPTY_DEMO_ATHLETE_INPUT);
  const [detailPanel, setDetailPanel] = useState<string | null>(null);

  const passport = useMemo(() => computeAthletePassportReadiness(input), [input]);
  const recruiting = useMemo(() => computeRecruitingReadiness(input), [input]);
  const sponsor = useMemo(() => computeSponsorReadiness(input), [input]);
  const momentum = useMemo(() => computeMomentumSnapshot(input), [input]);
  const gaps = useMemo(() => computeProofAssetGaps(input), [input]);
  const summary = useMemo(() => createParentCoachSummary(input), [input]);
  const plan = useMemo(() => createSevenDayAutopilotPlan(input), [input]);

  const displayName = getAthleteDisplayName(input);
  const missingGaps = gaps.filter((g) => !g.present);

  return (
    <div className="-mt-2 space-y-6">
      <AthleteDemoInputPanel value={input} onChange={setInput} compact />

      <motion.div
        className="overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-graphite/95 to-carbon/80 shadow-[0_0_40px_rgba(0,180,255,0.08)]"
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
      >
        <div className="border-b border-white/10 bg-graphite/60 px-4 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-hud text-[10px] uppercase tracking-[0.25em] text-gold">
              Passport preview
            </p>
            <div className="flex flex-wrap gap-2">
              <ReadinessLabelBadge label="usable-now" />
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald/30 bg-emerald/10 px-2.5 py-0.5 font-hud text-[9px] uppercase tracking-wider text-emerald">
                Parent-safe share
              </span>
            </div>
          </div>
        </div>

        <div className="grid gap-4 p-4 md:grid-cols-12 md:p-5">
          <motion.div variants={staggerItem} className="md:col-span-4">
            <div className="rounded-xl border border-white/10 bg-graphite/50 p-4">
              <h2 className="font-display text-xl text-white">{displayName}</h2>
              <p className="mt-1 text-sm text-muted">
                {input.position || "Add position"} · &apos;
                {String(input.graduationYear).slice(2)} · {input.sport}
              </p>
              {input.region ? (
                <p className="mt-1 text-xs text-muted">{input.region}</p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-1.5" id="readiness">
                <ScoreBadge label="Passport" score={passport.score} />
                <ScoreBadge label="Recruiting" score={recruiting.score} />
                <ScoreBadge label="Sponsor" score={sponsor.score} />
              </div>
            </div>
          </motion.div>

          <motion.div variants={staggerItem} className="md:col-span-3">
            <div className="flex h-full flex-col items-center justify-center rounded-xl border border-white/10 bg-graphite/50 p-3">
              <MomentumRing score={momentum.overall} size={110} sublabel="Activity signals" />
            </div>
          </motion.div>

          <motion.div variants={staggerItem} className="md:col-span-3">
            <div
              className="flex h-full flex-col rounded-xl border border-dashed border-white/20 bg-carbon/60 p-3"
              id="proof-assets"
            >
              <p className="font-hud text-[10px] uppercase tracking-wider text-gold">
                Missing proof ({missingGaps.length})
              </p>
              <ul className="mt-2 flex-1 space-y-1 overflow-y-auto text-xs text-muted">
                {missingGaps.slice(0, 4).map((g) => (
                  <li key={g.id}>• {g.label}</li>
                ))}
                {missingGaps.length === 0 ? (
                  <li className="text-emerald">Starter proof captured</li>
                ) : null}
              </ul>
              <LearnMoreButton
                onClick={() => setDetailPanel("gaps")}
                label="Full checklist"
              />
            </div>
          </motion.div>

          <motion.div variants={staggerItem} className="md:col-span-2" id="autopilot">
            <div className="flex h-full flex-col rounded-xl border border-electric/30 bg-electric/5 p-3">
              <p className="font-hud text-[10px] uppercase tracking-wider text-electric">
                Autopilot · Day 1
              </p>
              <p className="mt-2 font-display text-sm text-white">{plan[0]?.title}</p>
              <p className="mt-1 flex-1 text-[10px] text-muted line-clamp-3">
                {plan[0]?.action}
              </p>
              <p className="mt-2 font-hud text-[9px] uppercase tracking-wider text-amber-200/80">
                Draft only · human review
              </p>
            </div>
          </motion.div>
        </div>

        <div className="border-t border-white/10 px-4 py-3 md:px-5">
          <MomentumBars
            training={momentum.performance.score}
            proof={momentum.recruiting.score}
            visibility={momentum.content.score}
            readiness={momentum.opportunity.score}
          />
        </div>
      </motion.div>

      <section className="grid gap-4 lg:grid-cols-3">
        <ReadinessCard result={passport} onDetail={() => setDetailPanel("passport")} />
        <ReadinessCard result={recruiting} onDetail={() => setDetailPanel("recruiting")} />
        <ReadinessCard result={sponsor} onDetail={() => setDetailPanel("sponsor")} />
      </section>

      <section id="summary" className="grid gap-4 lg:grid-cols-2">
        <CopyableOutputCard
          label="Parent / coach summary"
          content={parentCoachSummaryText(input)}
          disclaimer="Draft-only · no outcome guarantees"
          onDownload={() =>
            downloadTextFile("athlete-summary.txt", parentCoachSummaryText(input))
          }
        />
        <CopyableOutputCard
          label="7-day Autopilot plan"
          content={sevenDayPlanText(input)}
          disclaimer="Draft-only actions · human review required"
          onDownload={() =>
            downloadTextFile("7-day-plan.txt", sevenDayPlanText(input))
          }
        />
        <CopyableOutputCard
          label="Proof checklist"
          content={proofChecklistText(input)}
          disclaimer="Missing fields create gaps — not fake completion"
        />
      </section>

      <WhatYouCanDoToday />

      <ExpandableDetailPanel
        open={detailPanel === "gaps"}
        onClose={() => setDetailPanel(null)}
        title="Proof asset gaps"
      >
        <ul className="space-y-3">
          {gaps.map((g) => (
            <li
              key={g.id}
              className={cn(
                "rounded-lg border p-3",
                g.present ? "border-emerald/30 bg-emerald/5" : "border-white/10",
              )}
            >
              <span className="font-display text-sm text-white">{g.label}</span>
              <span className="ml-2 text-[10px] uppercase text-muted">[{g.priority}]</span>
              <p className="mt-1 text-xs text-muted">{g.reason}</p>
              <p className="mt-1 text-xs">{g.present ? "✓ Captured" : "— Missing"}</p>
            </li>
          ))}
        </ul>
      </ExpandableDetailPanel>

      <ExpandableDetailPanel
        open={detailPanel === "passport"}
        onClose={() => setDetailPanel(null)}
        title={passport.label}
      >
        <ReadinessDetail result={passport} />
      </ExpandableDetailPanel>

      <ExpandableDetailPanel
        open={detailPanel === "recruiting"}
        onClose={() => setDetailPanel(null)}
        title={recruiting.label}
      >
        <ReadinessDetail result={recruiting} />
      </ExpandableDetailPanel>

      <ExpandableDetailPanel
        open={detailPanel === "sponsor"}
        onClose={() => setDetailPanel(null)}
        title={sponsor.label}
      >
        <ReadinessDetail result={sponsor} />
      </ExpandableDetailPanel>

      <ExpandableDetailPanel
        open={detailPanel === "summary-detail"}
        onClose={() => setDetailPanel(null)}
        title="Parent/coach-safe summary"
      >
        <p>{summary.paragraphs.join("\n\n")}</p>
        <p className="mt-4 text-xs text-amber-200/80">{summary.disclaimer}</p>
      </ExpandableDetailPanel>
    </div>
  );
}

function ScoreBadge({ label, score }: { label: string; score: number }) {
  const color =
    score >= 70 ? "text-emerald border-emerald/40" : score >= 40 ? "text-gold border-gold/40" : "text-muted border-white/20";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-hud text-[9px] uppercase tracking-wider",
        color,
      )}
    >
      {label} {score}
    </span>
  );
}

function ReadinessCard({
  result,
  onDetail,
}: {
  result: ReturnType<typeof computeAthletePassportReadiness>;
  onDetail: () => void;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-graphite/50 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-hud text-[10px] uppercase tracking-wider text-gold">
            {result.label}
          </p>
          <p className="mt-1 font-display text-2xl text-white">{result.score}</p>
        </div>
        <ReadinessLabelBadge label="usable-now" />
      </div>
      <ul className="mt-3 space-y-1 text-xs text-muted">
        {result.categories.slice(0, 3).map((c) => (
          <li key={c.id}>
            {c.label}: {c.reason}
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onDetail}
        className="mt-3 font-hud text-[10px] uppercase tracking-wider text-electric hover:underline"
      >
        Why this score →
      </button>
    </div>
  );
}

function ReadinessDetail({
  result,
}: {
  result: ReturnType<typeof computeAthletePassportReadiness>;
}) {
  return (
    <div className="space-y-4">
      <p className="text-sm">Score: {result.score}/100 — transparent categories below.</p>
      <ul className="space-y-3">
        {result.categories.map((c) => (
          <li key={c.id} className="rounded-lg border border-white/10 p-3">
            <div className="flex justify-between">
              <span className="text-white">{c.label}</span>
              <span className="text-gold">
                {c.score}/{c.maxScore}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted">{c.reason}</p>
          </li>
        ))}
      </ul>
      {result.gaps.length > 0 ? (
        <div>
          <p className="font-hud text-xs uppercase text-gold">Gaps</p>
          <ul className="mt-2 space-y-1 text-sm">
            {result.gaps.map((g) => (
              <li key={g}>• {g}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="text-xs text-muted">Momentum, not magic. No guarantees.</p>
    </div>
  );
}

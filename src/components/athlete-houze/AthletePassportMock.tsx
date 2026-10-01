"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { DEMO_ATHLETE_PASSPORT, DEMO_AUTOPILOT_MISSIONS } from "@/lib/athlete-houze";
import {
  ExpandableDetailPanel,
  InspectButton,
  LearnMoreButton,
  PassportPreviewCard,
  ReadinessTag,
} from "./visual";
import { staggerContainer, staggerItem } from "./visual/motion-presets";

export function AthletePassportMock() {
  const athlete = DEMO_ATHLETE_PASSPORT;
  const [detailPanel, setDetailPanel] = useState<"goals" | "parent" | "training" | null>(null);

  return (
    <div className="-mt-2 space-y-5">
      <PassportPreviewCard productScreen />

      <motion.div
        className="flex flex-wrap gap-2"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.2 }}
      >
        <ReadinessTag label="Proof captured" status="ready" />
        <ReadinessTag label="Recruiting-ready docs" status="progress" />
        <ReadinessTag label="Sponsor-ready structure" status="draft" />
      </motion.div>

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <p className="font-hud text-[10px] uppercase tracking-wider text-gold">Proof cards</p>
          <LearnMoreButton onClick={() => setDetailPanel("training")} label="Training snapshot" />
        </div>
        <motion.div
          className="mt-3 grid gap-3 sm:grid-cols-3"
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
        >
          {athlete.proofAssets.map((asset) => (
            <motion.button
              key={asset.id}
              type="button"
              variants={staggerItem}
              onClick={() => setDetailPanel("training")}
              className="group rounded-lg border border-white/10 bg-graphite/50 p-4 text-left transition hover:-translate-y-1 hover:border-gold/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
              aria-label={`Inspect proof: ${asset.title}`}
            >
              <p className="font-hud text-[10px] uppercase tracking-wider text-electric">{asset.type}</p>
              <p className="mt-1 font-display text-sm text-white">{asset.title}</p>
              <p className="mt-2 text-[10px] text-muted line-clamp-2">{asset.summary}</p>
              <InspectButton className="mt-3" />
            </motion.button>
          ))}
        </motion.div>
      </section>

      <div className="flex flex-wrap gap-3 border-t border-white/10 pt-4">
        <LearnMoreButton onClick={() => setDetailPanel("goals")} label="Goals" />
        <LearnMoreButton onClick={() => setDetailPanel("parent")} label="Parent summary" />
      </div>

      <ExpandableDetailPanel
        open={detailPanel === "goals"}
        onClose={() => setDetailPanel(null)}
        title="Goals"
      >
        <ul className="space-y-2">
          {athlete.goals.map((goal) => (
            <li key={goal}>• {goal}</li>
          ))}
        </ul>
      </ExpandableDetailPanel>

      <ExpandableDetailPanel
        open={detailPanel === "parent"}
        onClose={() => setDetailPanel(null)}
        title="Parent-safe summary"
      >
        <p>{athlete.parentSafeSummary}</p>
        <p className="mt-4">{athlete.recruitingReadiness}</p>
        <p className="mt-4">{athlete.sponsorReadiness}</p>
      </ExpandableDetailPanel>

      <ExpandableDetailPanel
        open={detailPanel === "training"}
        onClose={() => setDetailPanel(null)}
        title="Training snapshot"
      >
        <p>
          <span className="text-white/80">Focus:</span> {athlete.trainingSnapshot.focus}
        </p>
        <p className="mt-2">
          <span className="text-white/80">Sessions this month:</span>{" "}
          {athlete.trainingSnapshot.sessionsThisMonth}
        </p>
        <p className="mt-2">{athlete.trainingSnapshot.lastSessionSummary}</p>
        <p className="mt-4 text-xs text-muted">
          Autopilot next: {DEMO_AUTOPILOT_MISSIONS[0]?.title} — draft only.
        </p>
      </ExpandableDetailPanel>
    </div>
  );
}

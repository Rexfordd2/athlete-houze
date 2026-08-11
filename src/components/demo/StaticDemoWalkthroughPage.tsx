"use client";

import { useMemo, useState } from "react";
import { DemoScriptPanel } from "./DemoScriptPanel";
import { DemoWalkthrough } from "./DemoWalkthrough";
import { SafetyBanner } from "@/components/athlete-houze/SafetyBanner";
import { SectionHeader } from "@/components/athlete-houze/SectionHeader";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  CLOSING_QUESTIONS,
  COMMON_OBJECTIONS,
  FEEDBACK_QUESTIONS,
  NEXT_STEP_CHECKLIST,
  SAFETY_REMINDERS,
  WALKTHROUGH_AUDIENCES,
  getStaticWalkthroughRoutes,
  getWalkthroughScript,
  toWalkthroughSteps,
  type WalkthroughFlow,
} from "@/lib/demo/static-walkthrough-data";
import type { DemoAudience } from "@/lib/demo";

export function StaticDemoWalkthroughPage() {
  const [audience, setAudience] = useState<DemoAudience>("general");
  const [flow, setFlow] = useState<WalkthroughFlow>("15min");

  const script = useMemo(() => getWalkthroughScript(audience), [audience]);
  const steps = useMemo(
    () => toWalkthroughSteps(flow, audience),
    [flow, audience],
  );
  const routeSummary = useMemo(
    () => getStaticWalkthroughRoutes(flow),
    [flow],
  );
  const totalMinutes = routeSummary.reduce((sum, r) => sum + r.durationMin, 0);

  return (
    <div className="space-y-10">
      <SafetyBanner message="Founder demo walkthrough — read-only guide. Demo Walkthrough Data (Not Real Traction). No forms submit anywhere on this page." />

      <section>
        <SectionHeader
          title="Audience & flow"
          description="Select who you are demoing to and how much time you have. Talk tracks update from canonical demo scripts."
        />
        <GlassPanel className="mt-4 space-y-6">
          <div>
            <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
              Audience
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {WALKTHROUGH_AUDIENCES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setAudience(item.id)}
                  className={`rounded-sm border px-3 py-2 font-hud text-xs uppercase tracking-wide transition ${
                    audience === item.id
                      ? "border-gold/50 bg-gold/10 text-gold"
                      : "border-white/10 bg-white/5 text-muted hover:border-white/20 hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
              Flow
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(
                [
                  { id: "8min" as const, label: "8-minute teaser" },
                  { id: "15min" as const, label: "15-minute walkthrough" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFlow(item.id)}
                  className={`rounded-sm border px-3 py-2 font-hud text-xs uppercase tracking-wide transition ${
                    flow === item.id
                      ? "border-electric/50 bg-electric/10 text-electric"
                      : "border-white/10 bg-white/5 text-muted hover:border-white/20 hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="mt-3 text-sm text-muted">
              {routeSummary.length} stops · ~{totalMinutes} minutes ·{" "}
              {routeSummary.filter((r) => r.requiresDb).length} require database
            </p>
          </div>
        </GlassPanel>
      </section>

      <section>
        <DemoScriptPanel script={script} />
      </section>

      <section>
        <DemoWalkthrough steps={steps} />
      </section>

      <section>
        <SectionHeader
          title="Safety reminders"
          description="Review before every external demo."
        />
        <GlassPanel className="mt-4">
          <ul className="space-y-2">
            {SAFETY_REMINDERS.map((item) => (
              <li key={item} className="flex gap-2 text-sm text-muted">
                <span className="text-amber-400">!</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </GlassPanel>
      </section>

      <section>
        <SectionHeader
          title="Post-demo feedback questions"
          description="Ask aloud or capture in your external CRM after the call. Do not submit on this page."
        />
        <GlassPanel className="mt-4">
          <ol className="space-y-3">
            {FEEDBACK_QUESTIONS.map((question, index) => (
              <li key={question} className="text-sm text-muted">
                <span className="font-hud text-gold">{index + 1}.</span>{" "}
                {question}
              </li>
            ))}
          </ol>
        </GlassPanel>
      </section>

      <section>
        <SectionHeader
          title="Common objections"
          description="Paraphrase responses — do not read verbatim."
        />
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {COMMON_OBJECTIONS.map((item) => (
            <GlassPanel key={item.objection}>
              <p className="font-hud text-xs uppercase tracking-[0.15em] text-gold">
                They say
              </p>
              <p className="mt-2 text-sm text-white">{item.objection}</p>
              <p className="mt-3 font-hud text-xs uppercase tracking-[0.15em] text-electric">
                You respond
              </p>
              <p className="mt-2 text-sm text-muted">{item.response}</p>
            </GlassPanel>
          ))}
        </div>
      </section>

      <section>
        <SectionHeader
          title="Closing questions"
          description="End with one or two — then agree on a follow-up."
        />
        <GlassPanel className="mt-4">
          <ul className="space-y-2">
            {CLOSING_QUESTIONS.map((question) => (
              <li key={question} className="flex gap-2 text-sm text-muted">
                <span className="text-gold">→</span>
                <span>{question}</span>
              </li>
            ))}
          </ul>
        </GlassPanel>
      </section>

      <section>
        <SectionHeader
          title="Next-step checklist"
          description="After you hang up — offline only."
        />
        <GlassPanel className="mt-4">
          <ul className="space-y-2">
            {NEXT_STEP_CHECKLIST.map((item) => (
              <li key={item} className="flex gap-2 text-sm text-muted">
                <span className="text-emerald-400">□</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 border-t border-white/10 pt-4 text-xs text-white/60">
            Full capture guide: docs/DEMO_FEEDBACK_CAPTURE.md and
            docs/NEXT_10_DEMOS_PLAN.md in the repository.
          </p>
        </GlassPanel>
      </section>
    </div>
  );
}

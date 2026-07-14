"use client";

import { CrmPipelineVisual } from "./visual";
import { CopyableOutputCard } from "./value";
import { ReadinessLabelBadge } from "./value/ReadinessLabelBadge";
import {
  focusGroupQuestionsText,
  focusGroupTemplateText,
} from "@/lib/athlete-houze/value/copyable-outputs";

const FOCUS_SIGNAL_CATEGORIES = [
  { id: "proof-pain", label: "Proof organization pain", status: "not yet proven" as const },
  { id: "recruiting-confusion", label: "Recruiting workflow confusion", status: "not yet proven" as const },
  { id: "parent-alignment", label: "Parent/coach alignment need", status: "not yet proven" as const },
  { id: "outreach-safety", label: "Outreach safety concerns", status: "not yet proven" as const },
];

const SAMPLE_FEEDBACK_CARDS = [
  {
    id: "fb-1",
    role: "Parent (demo)",
    sport: "Football",
    quote: "We need a checklist before my son emails any coach.",
    signal: "proof-pain",
  },
  {
    id: "fb-2",
    role: "HS athlete (demo)",
    sport: "Football",
    quote: "I have clips but no idea which schools fit my level.",
    signal: "recruiting-confusion",
  },
  {
    id: "fb-3",
    role: "Club coach (demo)",
    sport: "Football",
    quote: "A parent-safe summary would help us stay aligned.",
    signal: "parent-alignment",
  },
];

export function DemandCrmSummary() {
  return (
    <div className="-mt-2 space-y-8">
      <div className="flex flex-wrap items-center gap-2">
        <ReadinessLabelBadge label="mock-data" />
        <span className="font-hud text-[10px] uppercase tracking-wider text-muted">
          Mock pipeline · not yet proven · no real PII
        </span>
      </div>

      <CrmPipelineVisual />

      <section>
        <p className="font-hud text-[10px] uppercase tracking-wider text-gold">
          Focus group signal categories
        </p>
        <p className="mt-1 text-xs text-muted">
          How feedback could become product proof — not live traction.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {FOCUS_SIGNAL_CATEGORIES.map((cat) => (
            <div
              key={cat.id}
              className="rounded-xl border border-white/10 bg-graphite/50 p-4"
            >
              <p className="font-display text-sm text-white">{cat.label}</p>
              <p className="mt-2 font-hud text-[9px] uppercase tracking-wider text-amber-200/80">
                {cat.status}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <p className="font-hud text-[10px] uppercase tracking-wider text-gold">
          Sample feedback cards · mock
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {SAMPLE_FEEDBACK_CARDS.map((card) => (
            <div
              key={card.id}
              className="rounded-xl border border-white/10 bg-graphite/40 p-4"
            >
              <p className="font-hud text-[9px] uppercase tracking-wider text-electric">
                {card.role} · {card.sport}
              </p>
              <p className="mt-2 text-sm text-muted">&ldquo;{card.quote}&rdquo;</p>
              <p className="mt-3 text-[10px] text-muted">Signal: {card.signal}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <CopyableOutputCard
          label="Focus group questions"
          content={focusGroupQuestionsText()}
          disclaimer="Opt-in participants only · no PII in demo notes"
        />
        <CopyableOutputCard
          label="Feedback capture template"
          content={focusGroupTemplateText()}
          disclaimer="Not yet proven — manual discovery only"
        />
      </section>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { AHMonogram } from "@/components/brand/Logo";
import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import { GlowButton } from "@/components/ui/GlowButton";
import { cn } from "@/lib/cn";
import type { InvestorProofType } from "@/data/investor-proof";
import {
  INVESTOR_NARRATIVE_SECTIONS,
  INVESTOR_PROOF_LABELS,
  ROADMAP_HORIZON_LABELS,
  resolveSectionEvidence,
  type InvestorNarrativeSection,
  type RoadmapHorizon,
} from "@/lib/investor-presentation";

type ViewMode = "scroll" | "presentation" | "print";

const PROOF_STYLES: Record<InvestorProofType, string> = {
  live_product: "border-emerald/40 bg-emerald/10 text-emerald",
  verified_internal_build: "border-electric/40 bg-electric/10 text-electric",
  still_validating: "border-gold/40 bg-gold/10 text-gold",
};

const HORIZON_STYLES: Record<RoadmapHorizon, string> = {
  now: "border-emerald/40 bg-emerald/10 text-emerald",
  next: "border-electric/40 bg-electric/10 text-electric",
  later: "border-white/20 bg-white/5 text-muted",
};

function ProofBadge({ type }: { type: InvestorProofType }) {
  return (
    <span
      className={cn(
        "inline-block rounded-sm border px-2 py-0.5 font-hud text-[10px] uppercase tracking-wider",
        PROOF_STYLES[type],
      )}
    >
      {INVESTOR_PROOF_LABELS[type]}
    </span>
  );
}

function HorizonBadge({ horizon }: { horizon: RoadmapHorizon }) {
  return (
    <span
      className={cn(
        "inline-block rounded-sm border px-2 py-0.5 font-hud text-[10px] uppercase tracking-wider",
        HORIZON_STYLES[horizon],
      )}
    >
      {ROADMAP_HORIZON_LABELS[horizon]}
    </span>
  );
}

function SectionBody({
  section,
  compact = false,
}: {
  section: InvestorNarrativeSection;
  compact?: boolean;
}) {
  const evidence = resolveSectionEvidence(section);

  return (
    <div className={cn("space-y-5", compact && "space-y-4")}>
      <div>
        <p className="font-hud text-[10px] tracking-[0.25em] text-gold uppercase">
          Section {section.number} · {section.title}
        </p>
        <h2
          className={cn(
            "mt-3 font-display tracking-wide text-white",
            compact ? "text-2xl md:text-3xl" : "text-3xl md:text-4xl",
          )}
        >
          {section.headline}
        </h2>
      </div>

      {section.body.map((p) => (
        <p key={p} className="max-w-3xl text-base leading-relaxed text-muted md:text-lg">
          {p}
        </p>
      ))}

      {section.bullets && section.bullets.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {section.bullets.map((item) => (
            <li
              key={item}
              className="rounded-sm border border-white/10 bg-white/[0.03] px-3 py-1.5 font-hud text-xs tracking-wide text-white/90"
            >
              {item}
            </li>
          ))}
        </ul>
      ) : null}

      {section.hypotheses && section.hypotheses.length > 0 ? (
        <div>
          <p className="mb-2 font-hud text-[10px] uppercase tracking-[0.2em] text-gold">
            Hypotheses — Still validating
          </p>
          <ul className="space-y-2">
            {section.hypotheses.map((item) => (
              <li
                key={item}
                className="border-l-2 border-gold/40 pl-3 text-sm italic text-muted"
              >
                {item}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {section.roadmapItems && section.roadmapItems.length > 0 ? (
        <ul className="grid gap-2 sm:grid-cols-2">
          {section.roadmapItems.map((item) => (
            <li
              key={`${item.horizon}-${item.label}`}
              className="rounded-sm border border-white/10 bg-graphite/50 p-3"
            >
              <div className="mb-1 flex items-center gap-2">
                <HorizonBadge horizon={item.horizon} />
              </div>
              <p className="font-hud text-sm text-white">{item.label}</p>
              {item.note ? (
                <p className="mt-1 text-xs text-muted">{item.note}</p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      <div>
        <p className="mb-2 font-hud text-[10px] uppercase tracking-[0.2em] text-gold">
          Evidence registry
        </p>
        <ul className="space-y-2">
          {evidence.map((claim) => (
            <li
              key={claim.id}
              className="flex flex-col gap-1 rounded-sm border border-white/10 bg-white/[0.02] px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-sm text-white/90">{claim.label}</p>
                <p className="text-xs text-muted">{claim.value}</p>
              </div>
              <ProofBadge type={claim.proofType} />
            </li>
          ))}
        </ul>
      </div>

      {section.proofLinks && section.proofLinks.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {section.proofLinks.map((link) => (
            <PrefetchSafeLink
              key={link.href}
              href={link.href}
              className="focus-ring rounded-sm border border-gold/30 bg-gold/5 px-3 py-2 font-hud text-xs uppercase tracking-wide text-gold-light hover:border-gold/50 hover:bg-gold/10"
            >
              {link.label} →
            </PrefetchSafeLink>
          ))}
        </div>
      ) : null}

      {section.cta ? (
        <div className="rounded-sm border border-gold/20 bg-[#4D6BFF]/5 p-5 md:p-8">
          <h3 className="font-display text-xl text-white">Review investor access</h3>
          <p className="mt-2 text-sm text-muted">
            Browse the evidence-controlled package and deck directly. Public investor pages do not collect personal details.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <PrefetchSafeLink
              href="/investor-deck"
              className="focus-ring rounded-sm border border-gold/30 bg-gold/5 px-3 py-2 font-hud text-xs uppercase tracking-wide text-gold-light hover:border-gold/50 hover:bg-gold/10"
            >
              View 20-slide deck →
            </PrefetchSafeLink>
            <PrefetchSafeLink
              href="/investor-package"
              className="focus-ring rounded-sm border border-white/15 px-3 py-2 font-hud text-xs uppercase tracking-wide text-white hover:border-gold/40 hover:text-gold"
            >
              Open investor package →
            </PrefetchSafeLink>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function InvestorPresentation() {
  const [mode, setMode] = useState<ViewMode>("scroll");
  const [index, setIndex] = useState(0);
  const total = INVESTOR_NARRATIVE_SECTIONS.length;
  const active = INVESTOR_NARRATIVE_SECTIONS[index]!;
  const progress = ((index + 1) / total) * 100;

  const goNext = useCallback(() => {
    setIndex((i) => Math.min(i + 1, total - 1));
  }, [total]);

  const goPrev = useCallback(() => {
    setIndex((i) => Math.max(i - 1, 0));
  }, []);

  const enterPresentation = useCallback(() => {
    setMode("presentation");
  }, []);

  const exitSpecialMode = useCallback(() => {
    setMode("scroll");
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "Escape") {
        exitSpecialMode();
        return;
      }
      if (e.key === "p" || e.key === "P") {
        if (e.metaKey || e.ctrlKey) return;
        e.preventDefault();
        setMode((m) => (m === "print" ? "scroll" : "print"));
        return;
      }
      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        setMode((m) => (m === "presentation" ? "scroll" : "presentation"));
        return;
      }
      if (
        e.key === "ArrowRight" ||
        e.key === "ArrowDown" ||
        e.key === "j" ||
        e.key === "J" ||
        e.key === " "
      ) {
        if (mode === "scroll" && e.key === " ") return;
        e.preventDefault();
        if (mode === "scroll") {
          enterPresentation();
        }
        goNext();
        return;
      }
      if (
        e.key === "ArrowLeft" ||
        e.key === "ArrowUp" ||
        e.key === "k" ||
        e.key === "K"
      ) {
        e.preventDefault();
        if (mode === "scroll") {
          enterPresentation();
        }
        goPrev();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enterPresentation, exitSpecialMode, goNext, goPrev, mode]);

  useEffect(() => {
    if (mode === "print") {
      const timer = window.setTimeout(() => {
        window.print();
      }, 250);
      return () => window.clearTimeout(timer);
    }
  }, [mode]);

  if (mode === "print") {
    return (
      <div className="investor-print bg-white text-black print:bg-white">
        <header className="mb-8 border-b border-black/20 pb-4">
          <p className="font-hud text-xs tracking-[0.2em] uppercase">Athlete Houze</p>
          <h1 className="font-display text-2xl">Investor Presentation</h1>
          <p className="text-sm">
            Evidence-controlled narrative. No invented revenue, waitlist, or partner traction.
          </p>
          <button
            type="button"
            className="mt-3 text-sm underline print:hidden"
            onClick={exitSpecialMode}
          >
            Exit print mode
          </button>
        </header>
        <div className="space-y-10">
          {INVESTOR_NARRATIVE_SECTIONS.map((section) => (
            <section
              key={section.id}
              className="break-inside-avoid border-b border-black/10 pb-6"
            >
              <SectionBody section={section} compact />
            </section>
          ))}
        </div>
      </div>
    );
  }

  if (mode === "presentation") {
    return (
      <div className="fixed inset-0 z-[80] flex flex-col bg-carbon text-white">
        <div
          className="h-1 bg-white/10"
          role="progressbar"
          aria-valuenow={index + 1}
          aria-valuemin={1}
          aria-valuemax={total}
          aria-label="Presentation progress"
        >
          <div className="h-full bg-gold transition-all" style={{ width: `${progress}%` }} />
        </div>
        <header className="flex items-center justify-between border-b border-white/10 px-4 py-3 md:px-8">
          <div className="flex items-center gap-3">
            <div className="h-7 w-7">
              <AHMonogram />
            </div>
            <p className="font-hud text-[10px] tracking-[0.2em] text-muted uppercase">
              {index + 1} / {total}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <GlowButton
              variant="ghost"
              className="!px-3 !py-2 !text-xs"
              onClick={goPrev}
              disabled={index === 0}
            >
              Prev
            </GlowButton>
            <GlowButton
              variant="ghost"
              className="!px-3 !py-2 !text-xs"
              onClick={goNext}
              disabled={index === total - 1}
            >
              Next
            </GlowButton>
            <GlowButton
              variant="ghost"
              className="!px-3 !py-2 !text-xs"
              onClick={() => setMode("print")}
            >
              Print
            </GlowButton>
            <GlowButton
              variant="ghost"
              className="!px-3 !py-2 !text-xs"
              onClick={exitSpecialMode}
            >
              Exit
            </GlowButton>
          </div>
        </header>
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center overflow-y-auto px-4 py-8 md:px-8">
          <SectionBody section={active} />
        </main>
        <p className="border-t border-white/10 px-4 py-2 text-center font-hud text-[10px] tracking-wide text-muted uppercase">
          ← → or J / K · F exit · P print · Esc exit
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="sticky top-0 z-40 -mx-4 border-b border-white/10 bg-carbon/90 px-4 py-3 backdrop-blur-xl sm:-mx-6 sm:px-6">
        <div
          className="mb-3 h-1 overflow-hidden rounded-full bg-white/10"
          role="progressbar"
          aria-valuenow={index + 1}
          aria-valuemin={1}
          aria-valuemax={total}
          aria-label="Section progress"
        >
          <div className="h-full bg-gold transition-all" style={{ width: `${progress}%` }} />
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-hud text-[10px] tracking-[0.2em] text-muted uppercase">
            Section {index + 1} of {total} · {active.title}
          </p>
          <div className="flex flex-wrap gap-2">
            <GlowButton
              variant="ghost"
              className="!px-3 !py-2 !text-xs"
              onClick={enterPresentation}
            >
              Presentation
            </GlowButton>
            <GlowButton
              variant="ghost"
              className="!px-3 !py-2 !text-xs"
              onClick={() => setMode("print")}
            >
              Print
            </GlowButton>
            <GlowButton href="/demo" variant="ghost" className="!px-3 !py-2 !text-xs">
              Live demo
            </GlowButton>
          </div>
        </div>
        <nav
          className="mt-3 flex gap-1 overflow-x-auto pb-1"
          aria-label="Investor sections"
        >
          {INVESTOR_NARRATIVE_SECTIONS.map((section, i) => (
            <button
              key={section.id}
              type="button"
              onClick={() => {
                setIndex(i);
                document
                  .getElementById(`investor-section-${section.id}`)
                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className={cn(
                "shrink-0 rounded-sm border px-2 py-1 font-hud text-[10px] uppercase tracking-wide",
                i === index
                  ? "border-gold/50 bg-gold/10 text-gold"
                  : "border-white/10 text-muted hover:border-white/25 hover:text-white",
              )}
              aria-current={i === index ? "true" : undefined}
            >
              {section.number}
            </button>
          ))}
        </nav>
      </div>

      <div className="space-y-10">
        {INVESTOR_NARRATIVE_SECTIONS.map((section, i) => (
          <section
            key={section.id}
            id={`investor-section-${section.id}`}
            className="scroll-mt-36 rounded-sm border border-white/10 bg-graphite/40 p-5 md:p-8"
            onFocusCapture={() => setIndex(i)}
            onMouseEnter={() => setIndex(i)}
          >
            <SectionBody section={section} />
          </section>
        ))}
      </div>
    </div>
  );
}

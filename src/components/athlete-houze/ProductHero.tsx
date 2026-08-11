"use client";

import { motion } from "framer-motion";
import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import { CarbonBackground } from "@/components/ui/CarbonBackground";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { buildManualBetaMailtoHref } from "@/lib/recruiting-board/manual-beta-onboarding";
import { HeroKeywordTicker, ProductChrome } from "./ProductChrome";
import { LiveGrowthStage, OpportunityUnlockVisual, SystemStackNodes } from "./visual";

const PARTNER_HREF = buildManualBetaMailtoHref();

const ECOSYSTEM_SUMMARY = [
  "Performance",
  "Opportunity",
  "Sports Technology",
  "Education",
  "Recovery",
  "Media",
  "Enterprise NIL Infrastructure",
] as const;

export function ProductHero() {
  const reduced = useReducedMotion();

  return (
    <CarbonBackground className="relative min-h-[100svh] overflow-hidden pt-20">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_20%,rgba(0,180,255,0.16),transparent_55%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_90%_10%,rgba(201,169,98,0.12),transparent_45%)]" />

      {!reduced ? (
        <div
          className="hud-scan-line pointer-events-none absolute inset-x-0 top-[38%] h-px bg-gradient-to-r from-transparent via-electric/40 to-transparent"
          aria-hidden
        />
      ) : null}

      <div className="relative z-10 mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 md:py-10">
        <div className="flex flex-col gap-6 md:gap-8">
          <motion.div
            className="mx-auto max-w-3xl text-center"
            initial={{ opacity: 1, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          >
            <p className="font-display text-xs tracking-[0.35em] text-gold md:text-sm">
              ATHLETE HOUZE
            </p>

            <h1 className="mt-3 font-display text-2xl leading-tight tracking-wide text-white text-balance sm:text-3xl md:text-4xl lg:text-[2.75rem]">
              The AI Growth Staff for the{" "}
              <span className="gold-gradient-text">Modern Athlete</span>
            </h1>

            <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-muted md:text-base">
              The athlete trains. Athlete Houze runs the growth engine — one connected loop from
              training to proof to visibility.
            </p>

            <div className="mt-4">
              <HeroKeywordTicker />
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <PrefetchSafeLink
                href="/experience"
                className="rounded-lg bg-gradient-to-r from-gold to-gold-dark px-6 py-2.5 font-hud text-xs uppercase tracking-wider text-carbon transition hover:shadow-[0_0_30px_rgba(201,169,98,0.45)] focus-ring"
              >
                Enter the experience
              </PrefetchSafeLink>
              <PrefetchSafeLink
                href="/recruiting-board"
                className="rounded-lg border border-electric/40 bg-electric/10 px-6 py-2.5 font-hud text-xs uppercase tracking-wider text-electric transition hover:bg-electric/20 focus-ring"
              >
                Open Recruiting Board
              </PrefetchSafeLink>
              <a
                href={PARTNER_HREF}
                className="rounded-lg border border-white/15 px-6 py-2.5 font-hud text-xs uppercase tracking-wider text-white transition hover:border-gold/40 hover:text-gold focus-ring"
              >
                Create Beta Account
              </a>
            </div>

            <p className="mt-3 text-[11px] text-muted/80">Momentum, not magic.</p>
          </motion.div>

          <LiveGrowthStage variant="hero" />
        </div>
      </div>
    </CarbonBackground>
  );
}

export function ProductLandingPage() {
  return (
    <ProductChrome>
      <ProductHero />

      <section id="growth-loop" className="scroll-mt-24 border-t border-white/10 bg-carbon py-16 md:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <p className="font-hud text-[10px] uppercase tracking-[0.25em] text-gold">Growth loop</p>
          <h2 className="mt-2 font-display text-2xl text-white md:text-3xl">
            Train → Prove → Get Seen → Unlock Opportunity
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Every surface reads from the same athlete context. Effort becomes proof. Proof becomes
            trust. Trust opens doors.
          </p>
          <div className="mt-10">
            <OpportunityUnlockVisual productMode />
          </div>
        </div>
      </section>

      <section id="system" className="scroll-mt-24 border-t border-white/10 bg-graphite/20 py-16 md:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <p className="font-hud text-[10px] uppercase tracking-[0.25em] text-gold">Connected system</p>
          <h2 className="mt-2 font-display text-2xl text-white md:text-3xl">
            One spine. Five workflow surfaces. Always in sync.
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Athlete Graph powers momentum, autopilot, passport, recruiting board, opportunity graph,
            public-source contacts, and draft-only outreach — not scattered apps.
          </p>
          <p className="mt-4 max-w-2xl text-sm text-muted">
            Ecosystem domains (destination map — not claimed live integrations):{" "}
            {ECOSYSTEM_SUMMARY.join(" · ")}.
          </p>
          <div className="mt-10">
            <SystemStackNodes />
          </div>
        </div>
      </section>

      <section className="border-t border-white/10 py-16 md:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="relative overflow-hidden rounded-2xl border border-gold/20 bg-gradient-to-br from-graphite/80 to-carbon p-8 text-center md:p-12">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(201,169,98,0.12),transparent_60%)]" />
            <div className="relative">
              <h2 className="font-display text-2xl text-white md:text-3xl">
                Step inside the growth engine
              </h2>
              <p className="mx-auto mt-3 max-w-lg text-sm text-muted">
                Walk the connected athlete journey — from training session to passport proof to
                recruiter-ready visibility.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-4">
                <PrefetchSafeLink
                  href="/experience"
                  className="rounded-lg bg-gradient-to-r from-gold to-gold-dark px-6 py-3 font-hud text-xs uppercase tracking-wider text-carbon transition hover:shadow-[0_0_24px_rgba(201,169,98,0.4)] focus-ring"
                >
                  Launch experience
                </PrefetchSafeLink>
                <PrefetchSafeLink
                  href="/investor-deck"
                  className="rounded-lg border border-white/15 px-6 py-3 font-hud text-xs uppercase tracking-wider text-white transition hover:border-gold/40 hover:text-gold focus-ring"
                >
                  Investor experience
                </PrefetchSafeLink>
              </div>
            </div>
          </div>
        </div>
      </section>
    </ProductChrome>
  );
}

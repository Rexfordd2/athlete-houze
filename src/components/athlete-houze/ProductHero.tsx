"use client";

import { motion } from "framer-motion";
import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import { CarbonBackground } from "@/components/ui/CarbonBackground";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { buildManualBetaMailtoHref } from "@/lib/recruiting-board/manual-beta-onboarding";
import { HeroKeywordTicker, ProductChrome } from "./ProductChrome";
import { LiveGrowthStage, OpportunityUnlockVisual, SystemStackNodes } from "./visual";

const ACCOUNT_HREF = buildManualBetaMailtoHref();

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
            className="mx-auto max-w-4xl text-center"
            initial={{ opacity: 1, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          >
            <p className="font-display text-xs tracking-[0.35em] text-gold md:text-sm">
              ATHLETE HOUZE · GUIDED BETA
            </p>

            <h1 className="mt-3 font-display text-3xl leading-tight tracking-wide text-white text-balance sm:text-4xl md:text-5xl">
              Turn recruiting information into{" "}
              <span className="gold-gradient-text">proof you can use</span>
            </h1>

            <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-muted md:text-base">
              Start with the free Athlete Opportunity Scan and public GameSpeed experience.
              Athlete Houze builds on your family&apos;s existing work. When you want guided
              research and a reviewed 14-day plan, the optional $150 Proof Sprint is
              arranged and paid for in person.
            </p>

            <div className="mt-4">
              <HeroKeywordTicker />
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <PrefetchSafeLink
                href="/opportunity-scan"
                className="rounded-lg bg-gradient-to-r from-gold to-gold-dark px-6 py-2.5 font-hud text-xs uppercase tracking-wider text-carbon transition hover:shadow-[0_0_30px_rgba(201,169,98,0.45)] focus-ring"
              >
                Start free 3–5 min scan
              </PrefetchSafeLink>
              <PrefetchSafeLink
                href="/proof-sprint"
                className="rounded-lg border border-electric/40 bg-electric/10 px-6 py-2.5 font-hud text-xs uppercase tracking-wider text-electric transition hover:bg-electric/20 focus-ring"
              >
                See the $150 Proof Sprint
              </PrefetchSafeLink>
            </div>

            <a
              href={ACCOUNT_HREF}
              className="mt-4 inline-block font-hud text-[10px] uppercase tracking-wider text-white/60 transition hover:text-gold focus-ring rounded-sm"
            >
              Create Beta Account
            </a>

            <p className="mt-3 text-[11px] text-muted/80">
              Partially manual. Human checked. No recruiting or financial outcome promises.
            </p>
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
          <p className="font-hud text-[10px] uppercase tracking-[0.25em] text-gold">The first result</p>
          <h2 className="mt-2 font-display text-2xl text-white md:text-3xl">
            Scan → Check → Build proof → Act for 14 days
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            The launch starts with one concrete job: organize recruiting information into usable
            proof and a practical next action. The larger ecosystem remains the destination.
          </p>
          <div className="mt-10">
            <OpportunityUnlockVisual productMode />
          </div>
        </div>
      </section>

      <section id="system" className="scroll-mt-24 border-t border-white/10 bg-graphite/20 py-16 md:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <p className="font-hud text-[10px] uppercase tracking-[0.25em] text-gold">Ecosystem vision</p>
          <h2 className="mt-2 font-display text-2xl text-white md:text-3xl">
            One athlete record can support a larger growth system.
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Athlete Graph is the spine. Additional workflow modules stay in the ecosystem
            vision until they are ready. They are not live integrations.
          </p>
          <p className="mt-4 max-w-2xl text-sm text-muted">
            Destination domains—not claimed live integrations: {ECOSYSTEM_SUMMARY.join(" · ")}.
          </p>
          <PrefetchSafeLink
            href="/recruiting-board"
            className="mt-5 inline-flex font-hud text-xs uppercase tracking-wider text-electric transition hover:text-white focus-ring rounded-sm"
          >
            Open Recruiting Board
          </PrefetchSafeLink>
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
              <h2 className="font-display text-2xl text-white md:text-3xl">Start with the scan</h2>
              <p className="mx-auto mt-3 max-w-lg text-sm text-muted">
                In 3–5 minutes, turn what you know into a clearer recruiting next step.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-4">
                <PrefetchSafeLink
                  href="/opportunity-scan"
                  className="rounded-lg bg-gradient-to-r from-gold to-gold-dark px-6 py-3 font-hud text-xs uppercase tracking-wider text-carbon transition hover:shadow-[0_0_24px_rgba(201,169,98,0.4)] focus-ring"
                >
                  Start free scan
                </PrefetchSafeLink>
                <PrefetchSafeLink
                  href="/proof-sprint"
                  className="rounded-lg border border-white/15 px-6 py-3 font-hud text-xs uppercase tracking-wider text-white transition hover:border-gold/40 hover:text-gold focus-ring"
                >
                  Review Proof Sprint
                </PrefetchSafeLink>
              </div>
            </div>
          </div>
        </div>
      </section>
    </ProductChrome>
  );
}

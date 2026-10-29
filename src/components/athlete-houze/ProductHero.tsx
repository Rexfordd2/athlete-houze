import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import { CarbonBackground } from "@/components/ui/CarbonBackground";
import {
  HOME_SECTION_IDS,
  RECRUITING_STEPS,
} from "@/lib/athlete-houze/ecosystem-home";
import { RECRUITING_FITMAP_PATH } from "@/lib/athlete-houze/athlete-nav";
import { buildManualBetaMailtoHref } from "@/lib/recruiting-board/manual-beta-onboarding";
import { AboutSection } from "./ecosystem-home/AboutSection";
import { AppClustersSection } from "./ecosystem-home/AppClustersSection";
import { ConnectToolsSection } from "./ecosystem-home/ConnectToolsSection";
import { HubOrbit } from "./ecosystem-home/HubOrbit";
import { IntelligenceHubSection } from "./ecosystem-home/IntelligenceHubSection";
import { ProductChrome } from "./ProductChrome";

const ACCOUNT_HREF = buildManualBetaMailtoHref();

const AUDIENCE_LINE = ["Athletes", "Parents", "Coaches", "Schools", "Organizations"] as const;

export function ProductHero() {
  return (
    <CarbonBackground className="relative overflow-hidden pt-20">
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_75%_35%,rgba(0,180,255,0.16),transparent_55%)]"
      />
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_10%_0%,rgba(201,169,98,0.12),transparent_45%)]"
      />

      <div className="relative z-10 mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-12 px-4 py-10 sm:px-6 md:py-16 lg:min-h-[calc(100svh-5rem)] lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-10">
        <div>
          <p className="font-display text-xs tracking-[0.4em] text-gold md:text-sm">
            ATHLETE HOUZE
          </p>

          <h1 className="mt-4 font-display text-[1.75rem] uppercase leading-[1.12] tracking-wide text-white sm:text-4xl lg:text-[2rem] xl:text-[2.75rem]">
            <span className="block">One athlete.</span>
            <span className="block">One intelligence hub.</span>
            <span className="gold-gradient-text block">A connected ecosystem.</span>
          </h1>

          <p className="mt-6 max-w-2xl text-base leading-relaxed text-white/80 md:text-lg">
            Athlete Houze brings athlete development, performance evidence, learning, recruiting
            preparation, and opportunity readiness into one connected intelligence experience.
            Specialized applications do the work. Athlete Houze brings the information together.
          </p>

          <p className="mt-5 max-w-2xl border-l-2 border-gold/60 pl-4 text-sm leading-relaxed text-white md:text-base">
            Your athletic journey shouldn&apos;t be scattered across disconnected applications.
            Athlete Houze provides one place to organize your progress, understand your
            development, and prepare for your next opportunity.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <a
              href={`#${HOME_SECTION_IDS.ecosystem}`}
              className="inline-flex min-h-12 items-center justify-center rounded-lg bg-gradient-to-r from-gold to-gold-dark px-6 py-3 font-hud text-sm font-semibold uppercase tracking-wider text-carbon transition hover:shadow-[0_0_30px_rgba(201,169,98,0.45)] focus-ring"
            >
              Explore the Ecosystem
            </a>
            <PrefetchSafeLink
              href="/recruiting-board"
              className="inline-flex min-h-12 items-center justify-center rounded-lg border border-electric/50 bg-electric/10 px-6 py-3 font-hud text-sm font-semibold uppercase tracking-wider text-electric transition hover:bg-electric/20 focus-ring"
            >
              Explore Recruiting
            </PrefetchSafeLink>
            <PrefetchSafeLink
              href="/opportunity-scan"
              className="inline-flex min-h-12 items-center justify-center rounded-lg border border-white/20 px-6 py-3 font-hud text-sm font-semibold uppercase tracking-wider text-white transition hover:border-gold/50 hover:text-gold focus-ring"
            >
              Start Free Opportunity Scan
            </PrefetchSafeLink>
          </div>

          <p className="mt-6 flex flex-wrap items-center gap-x-1.5 gap-y-1 font-hud text-xs uppercase tracking-[0.18em] text-muted">
            <span>Built for</span>
            {AUDIENCE_LINE.map((audience, index) => (
              <span key={audience} className="inline-flex items-center gap-1.5">
                <span className="text-white/85">{audience}</span>
                {index < AUDIENCE_LINE.length - 1 ? (
                  <>
                    <span aria-hidden className="text-white/30">
                      ·
                    </span>
                    <span className="sr-only">,</span>
                  </>
                ) : null}
              </span>
            ))}
          </p>
        </div>

        <HubOrbit />
      </div>
    </CarbonBackground>
  );
}

function RecruitingSection() {
  return (
    <section
      id={HOME_SECTION_IDS.recruiting}
      aria-labelledby="recruiting-heading"
      className="scroll-mt-24 border-t border-white/10 bg-graphite/20 py-16 md:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <p className="font-hud text-xs font-semibold uppercase tracking-[0.25em] text-gold">
          Recruiting pathway
        </p>
        <h2
          id="recruiting-heading"
          className="mt-3 max-w-4xl font-display text-2xl uppercase leading-tight tracking-wide text-white text-balance md:text-4xl"
        >
          Turn athletic development into recruiting readiness
        </h2>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-white/75">
          When it is time to think about the next level, the evidence you have already organized
          becomes the starting point. Research college programs, compare fit, and take practical
          steps — with every recommendation explained.
        </p>

        <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {RECRUITING_STEPS.map((step, index) => (
            <li
              key={step.title}
              className="rounded-xl border border-white/10 bg-carbon/60 p-5"
            >
              <span
                aria-hidden
                className="flex h-9 w-9 items-center justify-center rounded-full border border-electric/40 font-display text-xs text-electric"
              >
                {index + 1}
              </span>
              <p className="mt-4 font-display text-sm tracking-wide text-white md:text-base">
                {step.title}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-white/70">{step.body}</p>
            </li>
          ))}
        </ol>

        <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <PrefetchSafeLink
            href="/recruiting-board"
            className="inline-flex min-h-12 items-center justify-center rounded-lg bg-gradient-to-r from-gold to-gold-dark px-6 py-3 font-hud text-sm font-semibold uppercase tracking-wider text-carbon transition hover:shadow-[0_0_30px_rgba(201,169,98,0.45)] focus-ring"
          >
            Open Recruiting Board
          </PrefetchSafeLink>
          <PrefetchSafeLink
            href={RECRUITING_FITMAP_PATH}
            className="inline-flex min-h-12 items-center justify-center rounded-lg border border-electric/50 bg-electric/10 px-6 py-3 font-hud text-sm font-semibold uppercase tracking-wider text-electric transition hover:bg-electric/20 focus-ring"
          >
            Open Recruiting FitMap
            <span className="sr-only"> (sign-in required)</span>
          </PrefetchSafeLink>
          <PrefetchSafeLink
            href="/proof-sprint"
            className="inline-flex min-h-12 items-center justify-center rounded-lg border border-white/20 px-6 py-3 font-hud text-sm font-semibold uppercase tracking-wider text-white transition hover:border-gold/50 hover:text-gold focus-ring"
          >
            See the planned Proof Sprint
          </PrefetchSafeLink>
        </div>
        <p className="mt-4 text-sm text-white/70">
          The public Recruiting Board opens without an account. Saved boards and FitMap live in
          your private dashboard.
        </p>

        <p className="mt-8 max-w-4xl rounded-lg border border-white/10 bg-black/20 p-4 text-sm leading-relaxed text-white/75">
          Athlete Houze does not promise scholarships, roster spots, NIL income, or contact from
          coaches. It never contacts coaches for you: Message Studio drafts are copied and sent by
          you, one school at a time.
        </p>
      </div>
    </section>
  );
}

function StartSection() {
  return (
    <section
      id={HOME_SECTION_IDS.start}
      aria-labelledby="start-heading"
      className="scroll-mt-24 border-t border-white/10 bg-carbon py-16 md:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="relative overflow-hidden rounded-2xl border border-gold/25 bg-gradient-to-br from-graphite/80 to-carbon p-8 text-center md:p-12">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(201,169,98,0.14),transparent_60%)]"
          />
          <div className="relative">
            <p className="font-hud text-xs font-semibold uppercase tracking-[0.25em] text-gold">
              Free to start
            </p>
            <h2 id="start-heading" className="mt-3 font-display text-2xl text-white md:text-3xl">
              Start with a free Opportunity Scan
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-white/75 md:text-base">
              In 3–5 minutes, turn what you know into a clearer next step. The scan, Athlete
              Graph, FitMap, and Recruiting Board stay free. The planned $150 in-person Proof
              Sprint is a separate guided service and is not included or started by the scan.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
              <PrefetchSafeLink
                href="/opportunity-scan"
                className="inline-flex min-h-12 items-center justify-center rounded-lg bg-gradient-to-r from-gold to-gold-dark px-6 py-3 font-hud text-sm font-semibold uppercase tracking-wider text-carbon transition hover:shadow-[0_0_24px_rgba(201,169,98,0.4)] focus-ring"
              >
                Start Free Opportunity Scan
              </PrefetchSafeLink>
              <PrefetchSafeLink
                href="/proof-sprint"
                className="inline-flex min-h-12 items-center justify-center rounded-lg border border-white/20 px-6 py-3 font-hud text-sm font-semibold uppercase tracking-wider text-white transition hover:border-gold/50 hover:text-gold focus-ring"
              >
                Review the Proof Sprint
              </PrefetchSafeLink>
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 font-hud text-xs font-semibold uppercase tracking-wider">
              <a
                href={ACCOUNT_HREF}
                className="inline-flex min-h-11 items-center rounded-sm text-white/75 transition hover:text-gold focus-ring"
              >
                Create Beta Account
              </a>
              <PrefetchSafeLink
                href="/dashboard"
                prefetch={false}
                className="inline-flex min-h-11 items-center rounded-sm text-white/75 transition hover:text-gold focus-ring"
              >
                Go to your dashboard
                <span className="sr-only"> (sign-in required)</span>
              </PrefetchSafeLink>
            </div>
            <p className="mt-4 text-xs text-white/60">
              Partially manual. Human checked. No recruiting or financial outcome promises.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function ProductLandingPage() {
  return (
    <ProductChrome>
      <ProductHero />
      <IntelligenceHubSection />
      <AppClustersSection />
      <ConnectToolsSection />
      <RecruitingSection />
      <StartSection />
      <AboutSection />
    </ProductChrome>
  );
}

import Link from "next/link";
import { CarbonBackground } from "@/components/ui/CarbonBackground";
import { AthleteValueLoop } from "@/components/athlete-houze/value/AthleteValueLoop";
import { ProductChrome } from "./ProductChrome";
import { DemoExperience, LiveGrowthStage } from "./visual";

export function DemoHubPage() {
  return (
    <ProductChrome>
      <p className="sr-only">MVP Simulation · Works now</p>

      <CarbonBackground className="border-b border-white/10 pt-20">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 md:py-10">
          <div className="mx-auto mb-6 max-w-2xl text-center">
            <p className="font-hud text-[10px] uppercase tracking-[0.35em] text-amber-200/90">
              Demo
            </p>
            <p className="mt-2 font-display text-xs tracking-[0.35em] text-gold">
              GROWTH EXPERIENCE
            </p>
            <h1 className="mt-3 font-display text-2xl text-white md:text-3xl">
              Walk the connected athlete loop
            </h1>
            <p className="mt-2 text-sm text-muted">
              Demo walkthrough only — fictional sample schools stay inside this Demo surface.
              Switch roles, follow the journey, and open each surface — the same spine, different
              vantage points.
            </p>
          </div>
          <LiveGrowthStage variant="hero" />
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a
              href="#athlete-loop"
              className="rounded-lg bg-gradient-to-r from-gold to-gold-dark px-5 py-2.5 font-hud text-xs uppercase tracking-wider text-carbon transition hover:shadow-[0_0_20px_rgba(201,169,98,0.35)] focus-ring"
            >
              Try athlete loop ↓
            </a>
            <a
              href="#experience"
              className="rounded-lg border border-electric/40 bg-electric/10 px-5 py-2.5 font-hud text-xs uppercase tracking-wider text-electric transition hover:bg-electric/20 focus-ring"
            >
              Explore surfaces
            </a>
            <Link
              href="/dashboard/passport"
              className="rounded-lg border border-electric/40 bg-electric/10 px-5 py-2.5 font-hud text-xs uppercase tracking-wider text-electric transition hover:bg-electric/20 focus-ring"
            >
              Open passport
            </Link>
          </div>
        </div>
      </CarbonBackground>

      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <AthleteValueLoop />
      </div>

      <div id="experience" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-8 sm:px-6 md:py-10">
        <DemoExperience hideHero />
      </div>
    </ProductChrome>
  );
}

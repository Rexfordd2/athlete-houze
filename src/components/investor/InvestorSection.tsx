import { LogoBadge } from "@/components/brand/Logo";
import { CarbonBackground } from "@/components/ui/CarbonBackground";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { GlowButton } from "@/components/ui/GlowButton";
import { SectionShell } from "@/components/ui/SectionShell";

export function InvestorSection() {
  return (
    <CarbonBackground className="border-t border-white/5">
      <SectionShell id="investor" label="Investor Briefing">
        <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-2 lg:gap-16">
          <div>
            <p className="font-hud text-[10px] tracking-[0.25em] text-gold uppercase">
              Confidential Briefing · 20-Slide Deck
            </p>
            <h2 className="mt-4 font-display text-3xl leading-tight tracking-wide text-white md:text-4xl lg:text-5xl">
              The AI Growth Staff for the Modern Athlete
            </h2>
            <p className="mt-6 text-base leading-relaxed text-muted md:text-lg">
              Athlete Houze runs the growth engine around the athlete — proof,
              readiness, and opportunity documentation. Momentum, not magic.
            </p>
            <p className="font-accent mt-6 text-xl text-gold-light italic">
              The moat is the Athlete Graph.
            </p>

            <ul className="mt-8 space-y-3">
              {[
                "Growth Sprint wedge — assessment to passport to pilot",
                "Multi-stakeholder system with shared momentum",
                "Sponsor-readiness through proof and fit documentation",
                "Start narrow, prove the wedge, expand the ecosystem",
              ].map((item) => (
                <li key={item} className="flex items-center gap-3 font-hud text-sm text-white/90">
                  <span className="h-1 w-1 rounded-full bg-gold" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <GlassPanel className="border-gold/20 !p-8">
            <h3 className="font-display text-lg tracking-wide text-white">
              Request the Investor Deck
            </h3>
            <p className="mt-2 font-hud text-xs leading-relaxed text-muted">
              Want to browse first?{" "}
              <a
                href="/investors"
                className="text-gold-light underline-offset-2 transition-colors hover:text-gold hover:underline"
              >
                View the investor package
              </a>
              {" · "}
              <a
                href="/investor-deck"
                className="text-gold-light underline-offset-2 transition-colors hover:text-gold hover:underline"
              >
                20-slide deck
              </a>
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <GlowButton href="/investors">Open Investor Package</GlowButton>
              <GlowButton href="/investor-deck" variant="ghost">View Deck</GlowButton>
            </div>
          </GlassPanel>
        </div>

        <div className="mx-auto mt-16 max-w-6xl border border-[#4D6BFF]/20 bg-[#4D6BFF]/5 p-8 text-center md:p-12">
          <p className="font-hud text-[10px] tracking-[0.25em] text-[#6B8AFF] uppercase">
            The Ask · Seed Round
          </p>
          <p className="mt-4 font-display text-4xl tracking-wide text-white md:text-5xl">
            ~$300K
          </p>
          <p className="font-accent mx-auto mt-4 max-w-xl text-lg text-gold-light italic md:text-xl">
            Get Better. Get Seen. Get Followed. Get Recruiting-Ready. Get
            Opportunity-Ready.
          </p>
          <p className="mx-auto mt-4 max-w-lg text-sm text-muted">
            Seed capital to prove the Growth Sprint, build the Athlete Graph, and
            expand the growth engine stakeholder by stakeholder.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <GlowButton href="/investors">Investor Package</GlowButton>
            <GlowButton href="/investor-deck" variant="ghost">
              View Deck
            </GlowButton>
          </div>
        </div>
      </SectionShell>

      <footer className="border-t border-white/5 px-4 py-12 md:px-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 md:flex-row md:justify-between">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14">
              <LogoBadge />
            </div>
            <div>
              <p className="font-display text-xs tracking-[0.2em] text-white">ATHLETE HOUZE</p>
              <p className="font-hud text-xs text-muted">
                EST. 2023 · AI Growth Staff for the Modern Athlete
              </p>
            </div>
          </div>
          <nav className="flex flex-wrap items-center justify-center gap-4 font-hud text-xs tracking-widest text-muted uppercase">
            <a href="#ecosystem" className="transition-colors hover:text-white">
              Platform
            </a>
            <a href="#campus-map" className="transition-colors hover:text-white">
              Campus
            </a>
            <a href="#districts" className="transition-colors hover:text-white">
              Campus Areas
            </a>
            <a href="#investor" className="transition-colors hover:text-white">
              Investors
            </a>
            <a href="/investor-package" className="transition-colors hover:text-white">
              Investor Package
            </a>
            <a href="/demo" className="transition-colors hover:text-white">
              Demo
            </a>
            <a href="/investor-deck" className="transition-colors hover:text-white">
              Investor Deck
            </a>
          </nav>
          <p className="font-hud text-xs text-muted">
            © {new Date().getFullYear()} Athlete Houze. All rights reserved.
          </p>
        </div>
      </footer>
    </CarbonBackground>
  );
}

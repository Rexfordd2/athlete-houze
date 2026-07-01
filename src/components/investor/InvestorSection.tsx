import { LogoBadge } from "@/components/brand/Logo";
import { InvestorForm } from "@/components/investor/InvestorForm";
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
              Confidential Briefing · 15-Slide Deck
            </p>
            <h2 className="mt-4 font-display text-3xl leading-tight tracking-wide text-white md:text-4xl lg:text-5xl">
              Join the Campus Build.
            </h2>
            <p className="mt-6 text-base leading-relaxed text-muted md:text-lg">
              Athlete Houze is building the home base for the future of sports — a
              multi-part destination where training, NIL, recovery, education, and
              media grow together on one connected platform.
            </p>
            <p className="font-accent mt-6 text-xl text-gold-light italic">
              This is not a fitness app. This is a digital destination.
            </p>

            <ul className="mt-8 space-y-3">
              {[
                "Nine ways the brand makes money",
                "Proprietary training methods and IP",
                "Tools that help athletes earn at scale",
                "Luxury brand with a clear vision for sports",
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
                href="/investor-deck"
                className="text-gold-light underline-offset-2 transition-colors hover:text-gold hover:underline"
              >
                View the 15-slide deck
              </a>
            </p>
            <div className="mt-6">
              <InvestorForm />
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
            Start with the athlete. Build the future of sports around them.
          </p>
          <p className="mx-auto mt-4 max-w-lg text-sm text-muted">
            Seed capital to prove the model, build the community, and establish
            Athlete Houze as the home base for the modern athlete.
          </p>
          <div className="mt-8">
            <GlowButton href="/investor-deck">View Investor Deck</GlowButton>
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
                EST. 2023 · The Home Base for the Modern Athlete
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

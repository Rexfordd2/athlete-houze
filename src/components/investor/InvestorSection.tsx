import { LogoBadge } from "@/components/brand/Logo";
import { InvestorForm } from "@/components/investor/InvestorForm";
import { CarbonBackground } from "@/components/ui/CarbonBackground";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { SectionShell } from "@/components/ui/SectionShell";

export function InvestorSection() {
  return (
    <CarbonBackground className="border-t border-white/5">
      <SectionShell id="investor" label="Investor Briefing">
        <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 className="font-display text-3xl leading-tight tracking-wide text-white md:text-4xl lg:text-5xl">
              Join the Campus Build.
            </h2>
            <p className="mt-6 text-base leading-relaxed text-muted md:text-lg">
              Athlete Houze is assembling the infrastructure layer for the athlete
              economy — a multi-vertical platform where performance, NIL, recovery,
              education, and media compound into one investable ecosystem.
            </p>
            <p className="font-accent mt-6 text-xl text-gold-light italic">
              This is not a fitness app. This is a digital destination.
            </p>

            <ul className="mt-8 space-y-3">
              {[
                "Nine integrated revenue verticals",
                "Proprietary methodology and IP",
                "NIL-ready infrastructure at scale",
                "Luxury brand with category-defining vision",
              ].map((item) => (
                <li key={item} className="flex items-center gap-3 font-hud text-sm text-white/90">
                  <span className="h-1 w-1 rounded-full bg-gold" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <GlassPanel className="border-gold/20 !p-8">
            <h3 className="mb-6 font-display text-lg tracking-wide text-white">
              Request the Investor Deck
            </h3>
            <InvestorForm />
          </GlassPanel>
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
              <p className="font-hud text-xs text-muted">EST. 2023 · The Virtual Performance Campus</p>
            </div>
          </div>
          <p className="font-hud text-xs text-muted">
            © {new Date().getFullYear()} Athlete Houze. All rights reserved.
          </p>
        </div>
      </footer>
    </CarbonBackground>
  );
}

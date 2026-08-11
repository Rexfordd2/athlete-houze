import { GlowButton } from "@/components/ui/GlowButton";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { HERO_COPY, OUTCOME_DISCLAIMER } from "@/lib/ecosystem";
import { MockupNotice } from "./MockupNotice";

export function EcosystemHero() {
  return (
    <header id="hero" className="space-y-8 text-center">
      <MockupNotice />
      <div className="space-y-4">
        <p className="font-hud text-xs tracking-[0.35em] text-gold uppercase">
          Athlete Houze
        </p>
        <h1 className="font-display text-3xl leading-tight tracking-wide text-white md:text-5xl">
          {HERO_COPY.headline}
        </h1>
        <p className="text-lg leading-relaxed text-muted md:text-xl">
          {HERO_COPY.subheadline}
        </p>
      </div>

      <GlassPanel className="space-y-4 border-gold/20 !p-8">
        <p className="font-accent text-xl text-gold-light italic md:text-2xl">
          {HERO_COPY.coreLine}
        </p>
        <p className="font-hud text-sm tracking-wide text-white/90 uppercase">
          {HERO_COPY.trustLine}
        </p>
        <p className="inline-block rounded-sm border border-gold/40 bg-gold/10 px-3 py-1 font-hud text-[10px] tracking-[0.2em] text-gold uppercase">
          {HERO_COPY.badge}
        </p>
      </GlassPanel>

      <p className="mx-auto max-w-2xl text-sm leading-relaxed text-muted md:text-base">
        {HERO_COPY.purpose}
      </p>

      <p className="text-xs text-muted">{OUTCOME_DISCLAIMER}</p>

      <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
        <GlowButton href="#ecosystem-map">Explore the Map</GlowButton>
        <GlowButton href="/demo" variant="ghost">
          Back to Demo Hub
        </GlowButton>
      </div>
    </header>
  );
}

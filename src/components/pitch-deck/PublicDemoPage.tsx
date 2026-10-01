import Link from "next/link";
import { CarbonBackground } from "@/components/ui/CarbonBackground";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { GlowButton } from "@/components/ui/GlowButton";
import { SectionShell } from "@/components/ui/SectionShell";
import {
  getPublicDemoSummary,
  PUBLIC_SAFE_CLOSING_LINE,
} from "@/lib/pitch-deck";

const WALKTHROUGH_ROUTES = [
  { label: "Command Center", href: "/dashboard" },
  { label: "Athlete Passport", href: "/dashboard/passport" },
  { label: "Pilot Proof", href: "/dashboard/pilot-proof" },
  { label: "GTM Proof", href: "/dashboard/gtm-proof" },
  { label: "Founder Demo Ops", href: "/dashboard/demo" },
];

export function PublicDemoPage() {
  const summary = getPublicDemoSummary();

  return (
    <CarbonBackground className="min-h-screen">
      <SectionShell label="Public Demo · Sprint 10">
        <div className="mx-auto max-w-4xl space-y-10">
          <header className="space-y-4 text-center">
            <p className="font-hud text-xs tracking-[0.35em] text-gold uppercase">
              Athlete Houze
            </p>
            <h1 className="font-display text-3xl leading-tight tracking-wide text-white md:text-5xl">
              {summary.headline}
            </h1>
            <p className="text-lg leading-relaxed text-muted md:text-xl">
              {summary.subheadline}
            </p>
          </header>

          <GlassPanel className="space-y-6 border-gold/20 !p-8">
            <blockquote className="space-y-4 text-center">
              <p className="font-accent text-xl text-gold-light italic md:text-2xl">
                {summary.proofLine}
              </p>
              <p className="font-hud text-sm tracking-wide text-white/90 uppercase">
                {summary.trustLine}
              </p>
              <p className="text-base text-muted">{summary.moatLine}</p>
            </blockquote>
          </GlassPanel>

          <GlassPanel className="space-y-4 border-gold/20 !p-8">
            <h2 className="font-display text-lg tracking-wide text-white">
              Start Here
            </h2>
            <p className="text-sm leading-relaxed text-muted">
              If the live dashboard demo is unavailable, this ecosystem mockup
              explains the end-state clearly without requiring backend services.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              <GlowButton href="/ecosystem-demo">
                Explore the Ecosystem Mockup
              </GlowButton>
            </div>
          </GlassPanel>

          <GlassPanel className="space-y-4 !p-8">
            <h2 className="font-display text-lg tracking-wide text-white">
              Positioning
            </h2>
            <ul className="space-y-3 text-sm leading-relaxed text-muted md:text-base">
              <li>
                Athlete Houze is the AI Growth Staff for the Modern Athlete.
              </li>
              <li>
                The athlete trains. Athlete Houze runs the growth engine.
              </li>
              <li>{summary.proofLine}</li>
              <li>{summary.trustLine}</li>
            </ul>
          </GlassPanel>

          <GlassPanel className="space-y-4 !p-8">
            <h2 className="font-display text-lg tracking-wide text-white">
              Founder Walkthrough Routes
            </h2>
            <p className="text-sm text-muted">
              Deck slides 6–14 map to these app surfaces. All outreach and
              notifications remain draft-only in demo mode.
            </p>
            <ul className="grid gap-3 sm:grid-cols-2">
              {WALKTHROUGH_ROUTES.map((route) => (
                <li key={route.href}>
                  <Link
                    href={route.href}
                    className="block rounded-sm border border-white/10 bg-white/5 px-4 py-3 font-hud text-sm text-white/90 transition-colors hover:border-gold/30 hover:text-gold-light"
                  >
                    {route.label}
                    <span className="mt-1 block text-xs text-muted">
                      {route.href}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </GlassPanel>

          <footer className="space-y-4 text-center">
            <p className="font-display text-lg tracking-wide text-white md:text-xl">
              {PUBLIC_SAFE_CLOSING_LINE}
            </p>
            <p className="text-xs text-muted">
              Opportunity-readiness reflects organized proof and documentation —
              not recruiting, NIL, sponsor, or follower outcome guarantees.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              <GlowButton href="/dashboard">Enter Command Center</GlowButton>
              <GlowButton href="/investor-package" variant="ghost">
                Investor Package
              </GlowButton>
              <GlowButton href="/ecosystem-demo" variant="ghost">
                Ecosystem Mockup
              </GlowButton>
            </div>
          </footer>
        </div>
      </SectionShell>
    </CarbonBackground>
  );
}

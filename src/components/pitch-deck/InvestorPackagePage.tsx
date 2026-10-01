import Link from "next/link";
import { CarbonBackground } from "@/components/ui/CarbonBackground";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { GlowButton } from "@/components/ui/GlowButton";
import { SectionShell } from "@/components/ui/SectionShell";
import type { InvestorProofSummaryDeck } from "@/lib/pitch-deck";
import { PUBLIC_SAFE_CLOSING_LINE } from "@/lib/pitch-deck";

interface InvestorPackageSection {
  id: string;
  title: string;
  body: string;
  routePath?: string;
  bullets?: string[];
}

function buildSections(summary: InvestorProofSummaryDeck): InvestorPackageSection[] {
  return [
    {
      id: "problem",
      title: "Problem",
      body: summary.problem,
    },
    {
      id: "family-pain",
      title: "Family Pain",
      body: summary.familyPain,
    },
    {
      id: "solution",
      title: "Solution — Growth Engine",
      body: summary.growthEngineSolution,
      routePath: "/dashboard",
    },
    {
      id: "agent-system",
      title: "Agent System",
      body: summary.agentSystem,
      routePath: "/dashboard",
    },
    {
      id: "training-intelligence",
      title: "Training Intelligence",
      body: summary.trainingIntelligence,
      routePath: "/dashboard",
    },
    {
      id: "recruiting-fit",
      title: "Recruiting Intelligence — Fit, Not Hope",
      body: summary.recruitingFit,
      routePath: "/dashboard/passport",
    },
    {
      id: "content-engine",
      title: "Content Engine",
      body: summary.contentDistribution,
      routePath: "/dashboard",
    },
    {
      id: "distribution",
      title: "Distribution",
      body: "Posting is not enough — athletes need orchestrated distribution. Demo mode keeps outreach draft-only.",
      routePath: "/dashboard",
    },
    {
      id: "nilroster",
      title: "NILRoster Conversion",
      body: summary.nilRosterConversion,
      routePath: "/dashboard/passport",
    },
    {
      id: "sponsor-reliability",
      title: "Sponsor Reliability",
      body: summary.sponsorReliability,
      routePath: "/dashboard/pilot-proof",
    },
    {
      id: "alumni-channel",
      title: "Alumni Growth Channel",
      body: summary.alumniGrowthChannel,
      routePath: "/dashboard",
    },
    {
      id: "stakeholder-system",
      title: "Stakeholder System",
      body: summary.stakeholderMomentum,
      routePath: "/dashboard",
    },
    {
      id: "business-model",
      title: "Business Model",
      body: summary.monetizationPath,
      routePath: "/dashboard/pilot-proof",
    },
    {
      id: "wedge-strategy",
      title: "Wedge Strategy",
      body: summary.wedgeStrategy,
      routePath: "/dashboard/pilot-proof",
    },
    {
      id: "safety",
      title: "Safety & Trust Controls",
      body: summary.safetyTrust,
      routePath: "/dashboard/demo",
    },
    {
      id: "trust-promise",
      title: "Trust Promise",
      body: "Momentum, not magic. No outcome guarantees for recruiting, NIL, sponsors, followers, or offers.",
      routePath: "/demo",
    },
    {
      id: "moat",
      title: "Moat — Athlete Graph",
      body: summary.athleteGraphMoat,
      routePath: "/dashboard",
    },
    {
      id: "closing",
      title: "Closing",
      body: PUBLIC_SAFE_CLOSING_LINE,
      routePath: "/demo",
    },
  ];
}

interface InvestorPackagePageProps {
  summary: InvestorProofSummaryDeck;
}

export function InvestorPackagePage({ summary }: InvestorPackagePageProps) {
  const sections = buildSections(summary);

  return (
    <CarbonBackground className="min-h-screen">
      <SectionShell label="Investor Package · Sprint 10">
        <div className="mx-auto max-w-4xl space-y-10">
          <header className="space-y-4">
            <p className="font-hud text-xs tracking-[0.35em] text-gold uppercase">
              Confidential · Deck-Aligned
            </p>
            <h1 className="font-display text-3xl leading-tight tracking-wide text-white md:text-4xl">
              {summary.deckThesis}
            </h1>
            <p className="text-sm text-muted">
              Narrative follows the 20-slide pitch deck. Traction claims below
              are sourced from app data when available — not fabricated.
            </p>
          </header>

          <div className="space-y-6">
            {sections.map((section) => (
              <div key={section.id} id={section.id} className="scroll-mt-24">
              <GlassPanel
                className="space-y-3 !p-6"
              >
                <h2 className="font-display text-lg tracking-wide text-white">
                  {section.title}
                </h2>
                <p className="text-sm leading-relaxed text-muted md:text-base">
                  {section.body}
                </p>
                {section.routePath && (
                  <Link
                    href={section.routePath}
                    className="inline-block font-hud text-xs text-gold-light underline-offset-2 hover:text-gold hover:underline"
                  >
                    View in app: {section.routePath}
                  </Link>
                )}
              </GlassPanel>
              </div>
            ))}
          </div>

          <GlassPanel className="space-y-4 !p-8">
            <h2 className="font-display text-lg tracking-wide text-white">
              What Is Built
            </h2>
            <ul className="list-inside list-disc space-y-2 text-sm text-muted">
              {summary.currentProof.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </GlassPanel>

          {summary.demoWalkthroughData && summary.demoWalkthroughData.length > 0 && (
            <GlassPanel className="space-y-4 !p-8 border border-amber-500/20">
              <h2 className="font-display text-lg tracking-wide text-amber-200">
                Demo Walkthrough Data (Not Real Traction)
              </h2>
              <p className="text-sm text-muted">
                Demo-seeded pilot and GTM records are for founder walkthroughs only.
                They are not presented as evidenced customer traction.
              </p>
              <ul className="list-inside list-disc space-y-2 text-sm text-muted">
                {summary.demoWalkthroughData.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </GlassPanel>
          )}

          <GlassPanel className="space-y-4 !p-8">
            <h2 className="font-display text-lg tracking-wide text-white">
              What Is Stubbed / Not Yet Proven
            </h2>
            <ul className="list-inside list-disc space-y-2 text-sm text-muted">
              {summary.notYetProven.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </GlassPanel>

          <GlassPanel className="space-y-4 !p-8">
            <h2 className="font-display text-lg tracking-wide text-white">
              What Must Be Proven Next
            </h2>
            <ul className="list-inside list-disc space-y-2 text-sm text-muted">
              {summary.nextMilestones.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </GlassPanel>

          <div className="flex flex-wrap gap-4">
            <GlowButton href="/demo">Public Demo</GlowButton>
            <GlowButton href="/dashboard/demo" variant="ghost">
              Founder Demo Ops
            </GlowButton>
            <GlowButton href="/investor-deck" variant="ghost">
              Slide Deck
            </GlowButton>
          </div>
        </div>
      </SectionShell>
    </CarbonBackground>
  );
}

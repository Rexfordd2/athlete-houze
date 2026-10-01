import type { DemoAudience, DemoScriptSection } from "./types";
import { hasUnsafeGuaranteeLanguage } from "./types";
import { containsBannedClaim } from "@/lib/athlete-houze/safety";

const SCRIPTS: Record<DemoAudience, DemoScriptSection> = {
  parent: {
    headline: "Parent Demo Talk Track",
    opening:
      "We help your athlete develop, organize proof, and understand next steps.",
    keyPoints: [
      "Show the command center — what to work on today.",
      "Walk through the Athlete Passport — verified identity and momentum proof.",
      "Explain share-safe review before anything goes external.",
      "No outcome guarantees — this is structure and visibility, not hype.",
    ],
    closing:
      "The goal is clarity for your family: development, proof, and next steps you can trust.",
  },
  athlete: {
    headline: "Athlete Demo Talk Track",
    opening:
      "This shows what to work on, how to prove progress, and how to become easier to evaluate.",
    keyPoints: [
      "Today's missions from AI Growth Staff.",
      "Momentum gauges and proof cards in your passport.",
      "How coaches and sponsors see share-safe proof — not raw social metrics.",
    ],
    closing:
      "You stay in control of what gets shared. We help you build proof worth evaluating.",
  },
  coach: {
    headline: "Coach / School Demo Talk Track",
    opening:
      "This gives structure around development, visibility, documentation, and family communication.",
    keyPoints: [
      "Structured development view instead of scattered highlights.",
      "Passport and assessment report for documentation.",
      "Pilot proof layer for cohort-level visibility.",
    ],
    closing:
      "Better structure for development conversations — not recruiting outcome promises.",
  },
  school: {
    headline: "School Demo Talk Track",
    opening:
      "This gives structure around development, visibility, documentation, and family communication.",
    keyPoints: [
      "Athlete development operating system for your program.",
      "Documentation and proof for family and stakeholder communication.",
      "Pilot cohort tools for assessment events.",
    ],
    closing:
      "A safer way to organize athlete development without overpromising results.",
  },
  sponsor: {
    headline: "Sponsor Demo Talk Track",
    opening:
      "This creates a safer way to understand athlete fit, proof, and campaign readiness.",
    keyPoints: [
      "Sponsor readiness records — brand-safe athlete profiles.",
      "Pilot proof funnel — assessment to passport to campaign readiness.",
      "No invented revenue or follower guarantees.",
    ],
    closing:
      "Evaluate fit and proof before committing — drafts and review, not auto-send.",
  },
  investor: {
    headline: "Investor Demo Talk Track",
    opening:
      "This proves the wedge: athlete assessment, passport, proof, pilot traction, and GTM pipeline.",
    keyPoints: [
      "Command center → AI Growth Staff orchestration.",
      "Athlete Passport + momentum proof cards.",
      "Pilot proof metrics and founding athlete wedge.",
      "GTM proof: discovery interviews, pipeline, commitments — evidenced only.",
    ],
    closing:
      "We track what is proven vs. not proven yet. No fabricated traction metrics.",
  },
  operator: {
    headline: "Operator Demo Talk Track",
    opening: "This is the back office for running the athlete growth engine.",
    keyPoints: [
      "Demo readiness checks before every founder-led session.",
      "Explicit mutation guards — no auto-reset on page load.",
      "Health diagnostics without exposing secrets.",
    ],
    closing:
      "Run demos safely: prepare, check readiness, walk the route, capture feedback.",
  },
  general: {
    headline: "Founder Demo Talk Track",
    opening:
      "Athlete Houze is the AI Growth Staff for the Modern Athlete. The athlete focuses on training; Athlete Houze runs the growth engine.",
    keyPoints: [
      "Effort becomes proof. Proof becomes trust. Trust becomes opportunity.",
      "Command Center → Passport → Pilot Proof → GTM Proof.",
      "Momentum, not magic — the moat is the Athlete Graph.",
    ],
    closing:
      "Get Better. Get Seen. Get Followed. Get Recruiting-Ready. Get Opportunity-Ready.",
  },
};

export function getDemoScript(audience: DemoAudience = "general"): DemoScriptSection {
  return SCRIPTS[audience] ?? SCRIPTS.general;
}

export function validateDemoScriptsHaveNoGuarantees(): string[] {
  const violations: string[] = [];
  for (const [audience, script] of Object.entries(SCRIPTS)) {
    const text = [script.opening, ...script.keyPoints, script.closing].join(" ");
    if (hasUnsafeGuaranteeLanguage(text) || containsBannedClaim(text)) {
      violations.push(audience);
    }
  }
  return violations;
}

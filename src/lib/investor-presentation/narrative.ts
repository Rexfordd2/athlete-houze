/**
 * Evidence-controlled investor narrative (20 sections).
 * Claim IDs must resolve to publicDisplayPermission claims in the registry.
 */

import {
  getInvestorClaimById,
  type InvestorEvidenceClaim,
  type InvestorProofType,
} from "@/data/investor-proof";

export const INVESTOR_PROOF_LABELS: Record<InvestorProofType, string> = {
  live_product: "Live product",
  verified_internal_build: "Verified internal build evidence",
  still_validating: "Still validating",
};

export type RoadmapHorizon = "now" | "next" | "later";

export const ROADMAP_HORIZON_LABELS: Record<RoadmapHorizon, string> = {
  now: "Now",
  next: "Next",
  later: "Later",
};

export const CORE_GROWTH_LOOP = [
  "Develop",
  "Capture",
  "Understand",
  "Act",
  "Prove",
  "Share",
  "Create Opportunity",
  "Learn",
] as const;

export type InvestorProofLink = {
  href: string;
  label: string;
};

export type InvestorNarrativeSection = {
  id: string;
  number: number;
  title: string;
  headline: string;
  body: string[];
  bullets?: string[];
  /** Registry claim IDs — must be publicDisplayPermission: true */
  evidenceClaimIds: string[];
  proofLinks?: InvestorProofLink[];
  roadmapItems?: { label: string; horizon: RoadmapHorizon; note?: string }[];
  hypotheses?: string[];
  cta?: boolean;
};

/** Future ecosystem expansion — shown only after the football wedge. */
export const FUTURE_ECOSYSTEM_EXPANSION: {
  name: string;
  horizon: RoadmapHorizon;
  note: string;
}[] = [
  {
    name: "Monster Mastery",
    horizon: "next",
    note: "Physical training & development — expansion after wedge proof",
  },
  {
    name: "Vanta",
    horizon: "later",
    note: "Movement capture & assessment — future-state",
  },
  {
    name: "GameSpeed",
    horizon: "later",
    note: "Reaction & decision-speed — future-state",
  },
  {
    name: "NILRoster",
    horizon: "next",
    note: "Identity / portfolio / opportunity conversion — near-term expansion",
  },
  {
    name: "NIL Base",
    horizon: "later",
    note: "School/org NIL operations — future-state",
  },
  {
    name: "Secrets to Athleticism AI",
    horizon: "next",
    note: "Movement literacy & sport-transfer learning — near-term vision",
  },
  {
    name: "Rex Recovery Network",
    horizon: "next",
    note: "Recovery support & return-to-training organization — near-term",
  },
  {
    name: "Iron Grid",
    horizon: "later",
    note: "Athlete media & storytelling IP — future-state",
  },
  {
    name: "Alumni Impact Network",
    horizon: "next",
    note: "Alumni growth channel — near-term expansion",
  },
];

export const INVESTOR_NARRATIVE_SECTIONS: InvestorNarrativeSection[] = [
  {
    id: "thesis",
    number: 1,
    title: "Thesis",
    headline: "Athlete Houze is the AI Growth Staff for the Modern Athlete.",
    body: [
      "The athlete trains. Athlete Houze organizes visibility, documentation, readiness, and next actions — momentum families and evaluators can trust.",
      "Primary thesis is brand positioning. Live AI production integrations are not claimed in this MVP shell.",
    ],
    bullets: [...CORE_GROWTH_LOOP],
    evidenceClaimIds: [
      "inv-narrative-solution",
      "inv-trust-line",
      "inv-banner-no-invented-traction",
    ],
    proofLinks: [
      { href: "/demo", label: "Public demo hub" },
      { href: "/demo/walkthrough", label: "Founder walkthrough" },
    ],
  },
  {
    id: "problem",
    number: 2,
    title: "Problem",
    headline: "Athletes train hard but remain invisible.",
    body: [
      "Scattered highlights and disconnected tools do not create momentum families or evaluators can trust.",
      "Families need organized proof, clear next steps, and opportunity-readiness signals — not another static profile with outcome hype.",
    ],
    evidenceClaimIds: ["inv-narrative-problem", "inv-narrative-family-pain"],
  },
  {
    id: "tools-fail",
    number: 3,
    title: "Why existing tools fail",
    headline: "Highlights, team apps, and marketplaces are not a growth operating system.",
    body: [
      "Highlight platforms store clips. Team apps manage schedules. Marketplaces chase deals. None reliably turn daily work into share-safe proof and next actions.",
      "The cost of disorganized proof rose with NIL, the transfer portal, and social distribution.",
    ],
    evidenceClaimIds: ["inv-narrative-why-now"],
  },
  {
    id: "football-wedge",
    number: 4,
    title: "Football-first wedge",
    headline: "Start narrow — prove football recruiting workflows, then expand.",
    body: [
      "Football is the wedge: recruiting board targets, opportunity graph pathways, draft-only outreach, and family-safe proof.",
      "The wider ecosystem is expansion — not the entry point. Contact lists are tooling, not the product moat.",
    ],
    evidenceClaimIds: [
      "inv-narrative-wedge",
      "inv-module-recruiting-board",
      "inv-module-opportunity-graph",
    ],
    proofLinks: [
      { href: "/football", label: "Public football lead magnet" },
      { href: "/dashboard/recruiting-board", label: "Recruiting Board (demo)" },
    ],
  },
  {
    id: "live-product",
    number: 5,
    title: "Live product",
    headline: "Investor-safe product surfaces are live on workers.dev.",
    body: [
      "Public-safe demo routes and the investor presentation run on the workers.dev deployment.",
      "The branded apex domain is not yet proven as a shareable production URL. Production command center health remains Not yet proven.",
    ],
    evidenceClaimIds: [
      "inv-prod-workers-dev",
      "inv-current-proof-mvp-shell",
      "inv-module-investor-package",
      "inv-prod-custom-domain",
      "inv-prod-dashboard",
    ],
    proofLinks: [
      { href: "/demo", label: "Demo hub" },
      { href: "/investors", label: "This presentation" },
      { href: "/ecosystem-demo", label: "Ecosystem map (future-state)" },
    ],
  },
  {
    id: "family-workflow",
    number: 6,
    title: "Family workflow",
    headline: "Organized proof and next steps — not outcome hype.",
    body: [
      "Parents and guardians need a share-safe path: assessment → passport/proof → recruiting actions → human-reviewed drafts.",
      "Passport surfaces used in demos are labeled mock or demo where applicable.",
    ],
    evidenceClaimIds: [
      "inv-narrative-family-pain",
      "inv-module-athlete-passport",
      "inv-module-outreach-drafts",
    ],
    proofLinks: [
      { href: "/dashboard/passport", label: "Passport mock" },
      { href: "/demo/walkthrough", label: "Family talk track" },
    ],
  },
  {
    id: "athlete-graph",
    number: 7,
    title: "Athlete Graph",
    headline: "The moat is the longitudinal, permissioned Athlete Graph — not a contact list.",
    body: [
      "A contact list is operator tooling. The durable advantage is a permissioned graph of training signals, proof, readiness, and stakeholder context that compounds over time.",
      "Graph schema and data-access are verified internal build evidence; production migration is not yet applied.",
    ],
    evidenceClaimIds: [
      "inv-moat-line",
      "inv-module-athlete-graph",
      "inv-deck-nyp-graph-network-effects",
    ],
  },
  {
    id: "recruiting-board",
    number: 8,
    title: "Recruiting Board",
    headline: "Football-first weekly targets with explainable fit and draft-only outreach.",
    body: [
      "Athletes get a board of places to pursue, school comparison, and a clear next action — without promising scholarships or offers.",
      "Recruiter contact intelligence stays public-source and draft-only. Contact lake dumps are never shown publicly.",
    ],
    evidenceClaimIds: [
      "inv-module-recruiting-board",
      "inv-module-contact-engine",
      "inv-module-outreach-drafts",
      "inv-limitation-no-auto-outreach",
    ],
    proofLinks: [
      { href: "/dashboard/recruiting-board", label: "Recruiting Board" },
      { href: "/demo/contact-tools", label: "Contact tools demo (labeled)" },
    ],
  },
  {
    id: "interdisciplinary",
    number: 9,
    title: "Interdisciplinary system",
    headline: "One growth loop across development, proof, and stakeholders.",
    body: [
      "Athlete Houze coordinates the core loop — Develop → Capture → Understand → Act → Prove → Share → Create Opportunity → Learn.",
      "Momentum scores and autopilot next-best actions exist as verified internal builds; predictive validity remains Still validating.",
    ],
    bullets: [...CORE_GROWTH_LOOP],
    evidenceClaimIds: [
      "inv-module-momentum-scores",
      "inv-module-autopilot-plan",
      "inv-trust-line",
    ],
  },
  {
    id: "moat",
    number: 10,
    title: "Moat",
    headline: "Longitudinal permissioned Athlete Graph beats static lists.",
    body: [
      "Anyone can scrape directories. Few systems earn ongoing permission to connect training, proof, readiness, and stakeholder review over years.",
      "Network effects from graph density at scale remain Not yet proven.",
    ],
    evidenceClaimIds: ["inv-moat-line", "inv-deck-nyp-graph-network-effects"],
  },
  {
    id: "stakeholders",
    number: 11,
    title: "Stakeholders",
    headline: "Athletes, parents, coaches, schools, sponsors, alumni, and operators share momentum.",
    body: [
      "The wedge proves value with athletes and families first, then brings coaches, schools, and sponsors into share-safe review.",
      "Support-team collaboration UI exists as verified internal build; live invite email and production auth remain limited.",
    ],
    evidenceClaimIds: ["inv-narrative-wedge", "inv-closing-line"],
    proofLinks: [
      { href: "/dashboard/support-team", label: "Support team (demo auth)" },
    ],
  },
  {
    id: "business-model",
    number: 12,
    title: "Business-model hypotheses",
    headline: "Monetization paths are labeled hypotheses until evidenced.",
    body: [
      "We do not present revenue, waitlist, or partner pipeline numbers as traction.",
      "Every model below is a hypothesis — Still validating until manually recorded non-demo evidence exists.",
    ],
    hypotheses: [
      "Founding athlete packages anchored on assessment + passport proof (hypothesis)",
      "Pilot cohort Growth Sprints for schools/clubs (hypothesis)",
      "Sponsor-readiness documentation services (hypothesis)",
      "Partner / operator workflow fees after wedge validation (hypothesis)",
    ],
    evidenceClaimIds: [
      "inv-nyp-partner-revenue",
      "inv-nyp-founding-packages",
      "inv-nyp-paid-conversions",
      "inv-deck-nyp-repeatable-revenue",
    ],
  },
  {
    id: "gtm",
    number: 13,
    title: "Go-to-market",
    headline: "Prove the Growth Sprint with football families, then expand stakeholder by stakeholder.",
    body: [
      "GTM sequence: public football lead magnet → founding athlete demos → opt-in discovery → manual pilot evidence — never invented LOIs or interviews.",
      "Partner interest, discovery interviews, and QR scans are Not yet proven as public metrics.",
    ],
    evidenceClaimIds: [
      "inv-narrative-wedge",
      "inv-nyp-discovery-interviews",
      "inv-nyp-lois",
      "inv-nyp-waitlist",
    ],
    proofLinks: [{ href: "/football", label: "Football lead magnet" }],
  },
  {
    id: "evidence-today",
    number: 14,
    title: "Evidence today",
    headline: "What is built — labeled honestly.",
    body: [
      "Static MVP shell with public-safe demo routes is live product on workers.dev.",
      "Ecosystem map (14 modules) and journey loop are verified internal build — future-state mockup, not a live workflow.",
      "Passport and recruiter map mocks are explicitly fictional when shown publicly.",
    ],
    evidenceClaimIds: [
      "inv-current-proof-mvp-shell",
      "inv-current-proof-ecosystem-14",
      "inv-current-proof-fictional-mocks",
      "inv-limitation-no-production-integrations",
      "inv-limitation-no-certifications",
    ],
    proofLinks: [
      { href: "/demo", label: "Live demo" },
      { href: "/ecosystem-demo", label: "Ecosystem mockup" },
    ],
  },
  {
    id: "unproven",
    number: 15,
    title: "Unproven assumptions",
    headline: "What we will not pretend is proven.",
    body: [
      "Traction metrics, live distribution integrations, coach-validated fit at scale, graph network effects, and formal compliance certifications remain Not yet proven.",
    ],
    bullets: [
      "Waitlist signups — Not yet proven",
      "Partner pipeline revenue — Not yet proven",
      "Paid founding packages — Not yet proven",
      "Repeatable cohort retention — Not yet proven",
      "Live distribution integrations — Not yet proven",
      "Coach-validated fit models at scale — Not yet proven",
      "Athlete Graph network effects — Not yet proven",
      "Formal compliance certifications — Not yet proven",
    ],
    evidenceClaimIds: [
      "inv-nyp-waitlist",
      "inv-nyp-partner-revenue",
      "inv-nyp-founding-packages",
      "inv-nyp-cohort-retention",
      "inv-deck-nyp-live-distribution",
      "inv-deck-nyp-coach-validated-fit",
      "inv-deck-nyp-graph-network-effects",
      "inv-deck-nyp-formal-compliance",
    ],
  },
  {
    id: "roadmap",
    number: 16,
    title: "Roadmap",
    headline: "Now the wedge. Next the graph density. Later the ecosystem.",
    body: [
      "Future ecosystem brands appear only after the football wedge — labeled Now / Next / Later.",
    ],
    roadmapItems: [
      {
        label: "Football Recruiting Board + opportunity pathways",
        horizon: "now",
        note: "Wedge in private-pilot / demo use",
      },
      {
        label: "Static MVP shell on workers.dev",
        horizon: "now",
        note: "Live product for investor demos",
      },
      {
        label: "Athlete Graph enrichment & journey coverage",
        horizon: "next",
        note: "Verified build continuing; prod migrate later",
      },
      {
        label: "Evidenced pilot cohort metrics",
        horizon: "next",
        note: "Still validating — manual non-demo only",
      },
      ...FUTURE_ECOSYSTEM_EXPANSION.map((m) => ({
        label: m.name,
        horizon: m.horizon,
        note: m.note,
      })),
    ],
    evidenceClaimIds: [
      "inv-milestone-static-shell",
      "inv-milestone-pilot-metrics",
      "inv-module-ecosystem-demo",
    ],
  },
  {
    id: "trust-safety",
    number: 17,
    title: "Trust and safety",
    headline: "Momentum, not magic.",
    body: [
      "No production payments, auth, email, SMS, or live AI in this shell. No automatic outreach or scraping. No compliance or medical certifications claimed.",
      "Public language stays readiness and proof — never scholarship, NIL deal, follower, or offer guarantees.",
    ],
    evidenceClaimIds: [
      "inv-trust-line",
      "inv-limitation-no-production-integrations",
      "inv-limitation-no-auto-outreach",
      "inv-limitation-no-certifications",
      "inv-closing-line",
    ],
  },
  {
    id: "founder-fit",
    number: 18,
    title: "Founder-market fit",
    headline: "Only credentials already documented in this repository.",
    body: [
      "Documented founding-year claim: EST. 2023.",
      "No personal founder résumé (name, roles, athletic/career background, education, or years of experience) is published in repository docs or investor UI. We do not invent credentials.",
    ],
    evidenceClaimIds: ["inv-home-est-2023"],
  },
  {
    id: "ask",
    number: 19,
    title: "Ask",
    headline: "Seed round ask — fundraising, not traction.",
    body: [
      "Seed capital to prove the Growth Sprint, build the Athlete Graph, and expand stakeholder by stakeholder.",
      "The ask figure is a fundraising target. It is not revenue, ARR, waitlist size, or customer traction.",
    ],
    bullets: ["Seed ask: ~$300K"],
    evidenceClaimIds: ["inv-home-seed-ask", "inv-home-ask-use-of-funds"],
  },
  {
    id: "cta",
    number: 20,
    title: "CTA",
    headline: "Request a deck, walk the live proof, or book a demo conversation.",
    body: [
      "Use the approved investor lead form. Browse the public demo. Review this evidence-controlled narrative anytime.",
      "Get Better. Get Seen. Get Followed. Get Recruiting-Ready. Get Opportunity-Ready.",
    ],
    evidenceClaimIds: [
      "inv-closing-line",
      "inv-banner-no-invented-traction",
      "inv-prod-workers-dev",
    ],
    proofLinks: [
      { href: "/demo", label: "Live demo" },
      { href: "/demo/walkthrough", label: "Demo script" },
      { href: "/#investor", label: "Campus investor briefing" },
    ],
    cta: true,
  },
];

export function resolveSectionEvidence(
  section: InvestorNarrativeSection,
): InvestorEvidenceClaim[] {
  return section.evidenceClaimIds.map((id) => {
    const claim = getInvestorClaimById(id);
    if (!claim) {
      throw new Error(`Missing evidence claim: ${id} (section ${section.id})`);
    }
    return claim;
  });
}

export function listNarrativeEvidenceViolations(): {
  sectionId: string;
  claimId: string;
  reason: string;
}[] {
  const violations: { sectionId: string; claimId: string; reason: string }[] =
    [];

  for (const section of INVESTOR_NARRATIVE_SECTIONS) {
    for (const claimId of section.evidenceClaimIds) {
      const claim = getInvestorClaimById(claimId);
      if (!claim) {
        violations.push({
          sectionId: section.id,
          claimId,
          reason: "claim id not in registry",
        });
        continue;
      }
      if (!claim.publicDisplayPermission) {
        violations.push({
          sectionId: section.id,
          claimId,
          reason: "private/operator claim used in public narrative",
        });
      }
    }
  }

  return violations;
}

export function getNarrativeSectionById(
  id: string,
): InvestorNarrativeSection | undefined {
  return INVESTOR_NARRATIVE_SECTIONS.find((s) => s.id === id);
}

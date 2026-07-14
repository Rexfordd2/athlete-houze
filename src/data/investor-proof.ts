/**
 * Investor Evidence Registry — source of truth for claim classification.
 * Do not wire into investor presentation UI until a later Phase 11 rebuild.
 * Public claims only; operator/demo rows stay publicDisplayPermission: false.
 */

export const INVESTOR_PROOF_TYPES = [
  "live_product",
  "verified_internal_build",
  "still_validating",
] as const;

export type InvestorProofType = (typeof INVESTOR_PROOF_TYPES)[number];

export const INVESTOR_CLAIM_ENVIRONMENTS = [
  "local",
  "workers.dev",
  "production",
  "docs",
  "operator_tooling",
  "n/a",
] as const;

export type InvestorClaimEnvironment =
  (typeof INVESTOR_CLAIM_ENVIRONMENTS)[number];

export const NOT_YET_PROVEN_VALUE = "Not yet proven";

/** Fundraising ask claim — the only public `$` figure allowed by guards. */
export const SEED_ASK_CLAIM_ID = "inv-home-seed-ask";

export type InvestorEvidenceClaim = {
  id: string;
  label: string;
  value: string;
  source: string;
  verifiedDate: string;
  environment: InvestorClaimEnvironment;
  proofType: InvestorProofType;
  publicDisplayPermission: boolean;
  notes: string;
};

export type PublicClaimViolation = {
  claimId: string;
  reason: string;
};

const VERIFIED = "2026-07-14";

export const INVESTOR_EVIDENCE_CLAIMS: readonly InvestorEvidenceClaim[] = [
  // ── Safety banner (investor package) ───────────────────────────────────
  {
    id: "inv-banner-no-invented-traction",
    label: "Investor package safety banner",
    value:
      "Evidence-controlled investor summary. No invented revenue, waitlist, or partner traction.",
    source: "src/app/investors/page.tsx; src/components/investor/InvestorPresentation.tsx",
    verifiedDate: VERIFIED,
    environment: "workers.dev",
    proofType: "live_product",
    publicDisplayPermission: true,
    notes: "Public honesty guard on /investors; legacy /investor-package redirects; robots noindex.",
  },

  // ── Narrative positioning (STATIC_INVESTOR_PROOF) ───────────────────────
  {
    id: "inv-narrative-problem",
    label: "Problem statement",
    value:
      "Athletes train hard but remain invisible. Scattered highlights and disconnected tools do not create momentum families or evaluators can trust.",
    source: "src/lib/athlete-houze/proof-package.ts#problem",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Positioning narrative — not quantified market size.",
  },
  {
    id: "inv-narrative-family-pain",
    label: "Family pain",
    value:
      "Families need organized proof, clear next steps, and opportunity-readiness signals — not another static profile with outcome hype.",
    source: "src/lib/athlete-houze/proof-package.ts#familyPain",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Buyer-safe pain statement; no outcome guarantees.",
  },
  {
    id: "inv-narrative-solution",
    label: "Solution positioning",
    value:
      "Athlete Houze is the AI Growth Staff for the modern athlete. The athlete trains; the system organizes visibility, documentation, and readiness.",
    source: "src/lib/athlete-houze/proof-package.ts#solution",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Product positioning — 'AI Growth Staff' is brand language, not a live-AI production claim.",
  },
  {
    id: "inv-narrative-wedge",
    label: "Growth Sprint wedge",
    value:
      "Start narrow — prove the Growth Sprint (assess → passport → proof → share → validate demand) — then expand the ecosystem.",
    source: "src/lib/athlete-houze/proof-package.ts#wedge",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Strategy claim; multi-cohort proof not yet evidenced.",
  },
  {
    id: "inv-narrative-why-now",
    label: "Why now",
    value:
      "NIL, transfer portal, and social distribution raised the cost of disorganized proof. Families and operators need a safer documentation layer.",
    source: "src/lib/athlete-houze/proof-package.ts#whyNow",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Market context narrative; not traction.",
  },
  {
    id: "inv-trust-line",
    label: "Trust promise",
    value: "Momentum, not magic.",
    source: "src/lib/athlete-houze/proof-package.ts#trustLine; docs/SAFETY_AND_TRUST_RULES.md",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "verified_internal_build",
    publicDisplayPermission: true,
    notes: "Canonical safe public trust line.",
  },
  {
    id: "inv-moat-line",
    label: "Moat line",
    value: "The moat is the Athlete Graph.",
    source: "src/lib/athlete-houze/proof-package.ts#moatLine",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Strategic moat thesis; graph density / network effects not yet proven.",
  },
  {
    id: "inv-closing-line",
    label: "Public-safe closing line",
    value:
      "Get Better. Get Seen. Get Followed. Get Recruiting-Ready. Get Opportunity-Ready.",
    source: "src/lib/pitch-deck/deck-slides.ts#PUBLIC_SAFE_CLOSING_LINE",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "verified_internal_build",
    publicDisplayPermission: true,
    notes: "Public copy uses Recruiting-Ready (not Get Recruited).",
  },

  // ── MVP modules listed on investor package ─────────────────────────────
  {
    id: "inv-module-athlete-graph",
    label: "MVP module — Athlete Graph",
    value: "Athlete Graph (data spine) — schema + data-access complete; prod migrate not applied",
    source: "src/lib/athlete-houze/proof-package.ts#mvpModules; docs/FOOTBALL_BETA_EXECUTION_STATUS.md#Phase4",
    verifiedDate: "2026-07-13",
    environment: "local",
    proofType: "verified_internal_build",
    publicDisplayPermission: true,
    notes: "Not live_product: production migration not applied.",
  },
  {
    id: "inv-module-momentum-scores",
    label: "MVP module — Momentum Scores",
    value: "Momentum Scores (growth measurement) — built in product shell",
    source: "src/lib/athlete-houze/proof-package.ts#mvpModules; src/lib/athlete-houze/momentum-scores.ts",
    verifiedDate: VERIFIED,
    environment: "local",
    proofType: "verified_internal_build",
    publicDisplayPermission: true,
    notes: "Internal scoring helpers exist; predictive validity still_validating separately.",
  },
  {
    id: "inv-module-autopilot-plan",
    label: "MVP module — Autopilot Plan",
    value: "Autopilot Plan (next-best actions) — built in command center shell",
    source: "src/lib/athlete-houze/proof-package.ts#mvpModules",
    verifiedDate: "2026-07-13",
    environment: "local",
    proofType: "verified_internal_build",
    publicDisplayPermission: true,
    notes: "Production /dashboard still 500 on workers.dev — do not claim live_product there.",
  },
  {
    id: "inv-module-athlete-passport",
    label: "MVP module — Athlete Passport",
    value: "Athlete Passport (proof/profile mock)",
    source: "src/lib/athlete-houze/proof-package.ts#mvpModules; docs/CURSOR_HANDOFF.md",
    verifiedDate: VERIFIED,
    environment: "workers.dev",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Explicitly labeled mock/demo — not live production passport.",
  },
  {
    id: "inv-module-recruiting-board",
    label: "MVP module — Recruiting Board",
    value: "Recruiting Board (football-first weekly targets) — private-pilot ready slices",
    source: "src/lib/athlete-houze/proof-package.ts#mvpModules; docs/FOOTBALL_BETA_EXECUTION_STATUS.md#Phase2-3",
    verifiedDate: "2026-07-13",
    environment: "local",
    proofType: "verified_internal_build",
    publicDisplayPermission: true,
    notes: "QA: private-pilot ready; not production-proven traction.",
  },
  {
    id: "inv-module-opportunity-graph",
    label: "MVP module — Football Opportunity Graph",
    value: "Football Opportunity Graph (places to keep playing)",
    source: "src/lib/athlete-houze/proof-package.ts#mvpModules; src/lib/athlete-houze/football-opportunity-graph.ts",
    verifiedDate: VERIFIED,
    environment: "local",
    proofType: "verified_internal_build",
    publicDisplayPermission: true,
    notes: "Source-linked pathways in repo; full contact lake stays operator-only.",
  },
  {
    id: "inv-module-contact-engine",
    label: "MVP module — Recruiter Contact Engine",
    value: "Recruiter Contact Engine (public-source contacts) — operator tooling",
    source: "src/lib/athlete-houze/proof-package.ts#mvpModules; tools/football-contact-engine",
    verifiedDate: VERIFIED,
    environment: "operator_tooling",
    proofType: "verified_internal_build",
    publicDisplayPermission: true,
    notes: "Capability exists as tooling; do not publish contact counts or lake dumps.",
  },
  {
    id: "inv-module-outreach-drafts",
    label: "MVP module — Coach Outreach Drafts",
    value: "Coach Outreach Drafts (draft-only individual outreach)",
    source: "src/lib/athlete-houze/proof-package.ts#mvpModules; docs/SAFETY_AND_TRUST_RULES.md",
    verifiedDate: VERIFIED,
    environment: "local",
    proofType: "verified_internal_build",
    publicDisplayPermission: true,
    notes: "Draft-only; no automated email/SMS sending.",
  },
  {
    id: "inv-module-ecosystem-demo",
    label: "MVP module — Ecosystem Demo",
    value: "Ecosystem Demo (future-state map)",
    source: "src/lib/athlete-houze/proof-package.ts#mvpModules; /ecosystem-demo",
    verifiedDate: VERIFIED,
    environment: "workers.dev",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Future-state mockup — not a live product workflow.",
  },
  {
    id: "inv-module-investor-package",
    label: "MVP module — Investor Package",
    value: "Investor Presentation (honest proof narrative) at /investors",
    source: "src/app/investors/page.tsx; SITE-HANDOFF.md",
    verifiedDate: VERIFIED,
    environment: "workers.dev",
    proofType: "live_product",
    publicDisplayPermission: true,
    notes: "Evidence-controlled investor narrative live on workers.dev; noindex. /investor-package redirects here.",
  },

  // ── Proof plan / limitations / milestones ──────────────────────────────
  {
    id: "inv-proof-plan",
    label: "Proof plan (forward-looking)",
    value:
      "Repeat Growth Sprint with founding cohorts; record opt-in discovery with evidenced metrics; convert pilot funnel with manual evidence; expand sport-by-sport after football validation",
    source: "src/lib/athlete-houze/proof-package.ts#proofPlan",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Plan only — not completed traction.",
  },
  {
    id: "inv-limitation-no-production-integrations",
    label: "Limitation — no production payments/auth/email/SMS/live AI",
    value: "No production payments, auth, email, SMS, or live AI in this shell",
    source: "src/lib/athlete-houze/proof-package.ts#limitations",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "verified_internal_build",
    publicDisplayPermission: true,
    notes: "Accurate MVP non-goal / limitation disclosure.",
  },
  {
    id: "inv-limitation-no-auto-outreach",
    label: "Limitation — no automatic outreach or scraping",
    value: "No automatic outreach or scraping",
    source: "src/lib/athlete-houze/proof-package.ts#limitations",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "verified_internal_build",
    publicDisplayPermission: true,
    notes: "Matches safety posture and contact-engine rules.",
  },
  {
    id: "inv-limitation-db-optional",
    label: "Limitation — DB command center optional for public MVP",
    value:
      "DB-backed command center optional — not required for public MVP routes",
    source: "src/lib/athlete-houze/proof-package.ts#limitations",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "verified_internal_build",
    publicDisplayPermission: true,
    notes: "Public MVP routes are static/demo-capable.",
  },
  {
    id: "inv-limitation-no-certifications",
    label: "Limitation — no compliance or medical certifications claimed",
    value: "No compliance or medical certifications claimed",
    source: "src/lib/athlete-houze/proof-package.ts#limitations",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "verified_internal_build",
    publicDisplayPermission: true,
    notes: "Aligned with docs/SAFETY_AND_TRUST_RULES.md banned claims.",
  },
  {
    id: "inv-milestone-static-shell",
    label: "Milestone — static MVP shell on public routes",
    value: "Static MVP shell live on all public routes",
    source: "src/lib/athlete-houze/proof-package.ts#nextMilestones; SITE-HANDOFF.md",
    verifiedDate: VERIFIED,
    environment: "workers.dev",
    proofType: "live_product",
    publicDisplayPermission: true,
    notes: "workers.dev only; branded apex blocked.",
  },
  {
    id: "inv-milestone-pilot-metrics",
    label: "Milestone — first evidenced pilot cohort metrics",
    value: NOT_YET_PROVEN_VALUE,
    source: "src/lib/athlete-houze/proof-package.ts#nextMilestones",
    verifiedDate: VERIFIED,
    environment: "n/a",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Requires manually recorded non-demo pilot evidence.",
  },
  {
    id: "inv-milestone-recruiter-map-seed",
    label: "Milestone — football recruiter map seed from public directories",
    value: "Football recruiter map seed from public directories (operator tooling + mocks)",
    source: "src/lib/athlete-houze/proof-package.ts#nextMilestones; tools/football-contact-engine",
    verifiedDate: VERIFIED,
    environment: "operator_tooling",
    proofType: "verified_internal_build",
    publicDisplayPermission: true,
    notes: "Seed exists in tooling; public UIs use mocks/previews — not full lake.",
  },
  {
    id: "inv-milestone-outreach-validated",
    label: "Milestone — coach outreach drafts validated with pilot families",
    value: NOT_YET_PROVEN_VALUE,
    source: "src/lib/athlete-houze/proof-package.ts#nextMilestones",
    verifiedDate: VERIFIED,
    environment: "n/a",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Pilot family validation not yet recorded as evidenced traction.",
  },

  // ── Current proof (static package) ─────────────────────────────────────
  {
    id: "inv-current-proof-mvp-shell",
    label: "What is built — static MVP shell",
    value: "Static MVP shell with public-safe demo routes",
    source: "src/lib/athlete-houze/proof-package.ts#currentProof; /demo; /investor-package",
    verifiedDate: VERIFIED,
    environment: "workers.dev",
    proofType: "live_product",
    publicDisplayPermission: true,
    notes: "Investor-safe to demo on workers.dev per SITE-HANDOFF.md.",
  },
  {
    id: "inv-current-proof-ecosystem-14",
    label: "What is built — ecosystem map module count",
    value: "Ecosystem map with 14 modules and journey loop (future-state mockup)",
    source: "src/lib/athlete-houze/proof-package.ts#currentProof; src/lib/athlete-houze/ecosystem-data.ts#ECOSYSTEM_MODULES",
    verifiedDate: VERIFIED,
    environment: "workers.dev",
    proofType: "verified_internal_build",
    publicDisplayPermission: true,
    notes: "Count matches ECOSYSTEM_MODULES (14). Map is future-state — not live workflow.",
  },
  {
    id: "inv-current-proof-fictional-mocks",
    label: "What is built — fictional passport and recruiter map mocks",
    value: "Fictional athlete passport and recruiter map mocks",
    source: "src/lib/athlete-houze/proof-package.ts#currentProof",
    verifiedDate: VERIFIED,
    environment: "workers.dev",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Honestly labeled fictional/mock — must never be presented as live traction.",
  },

  // ── Not yet proven traction (static package + CRM) ──────────────────────
  {
    id: "inv-nyp-waitlist",
    label: "Waitlist signups",
    value: NOT_YET_PROVEN_VALUE,
    source: "src/lib/athlete-houze/proof-package.ts#notYetProven; src/lib/athlete-houze/demand-crm.ts",
    verifiedDate: VERIFIED,
    environment: "n/a",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "No invented signup count.",
  },
  {
    id: "inv-nyp-partner-revenue",
    label: "Partner pipeline revenue",
    value: NOT_YET_PROVEN_VALUE,
    source: "src/lib/athlete-houze/proof-package.ts#notYetProven",
    verifiedDate: VERIFIED,
    environment: "n/a",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Revenue hypothesis must not be shown as traction.",
  },
  {
    id: "inv-nyp-founding-packages",
    label: "Paid founding packages",
    value: NOT_YET_PROVEN_VALUE,
    source: "src/lib/athlete-houze/proof-package.ts#notYetProven",
    verifiedDate: VERIFIED,
    environment: "n/a",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Demo seed $299 offer is walkthrough-only — not this public metric.",
  },
  {
    id: "inv-nyp-cohort-retention",
    label: "Repeatable cohort retention",
    value: NOT_YET_PROVEN_VALUE,
    source: "src/lib/athlete-houze/proof-package.ts#notYetProven",
    verifiedDate: VERIFIED,
    environment: "n/a",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "No multi-cohort retention evidence.",
  },
  {
    id: "inv-nyp-partner-interest",
    label: "Partner interest logged",
    value: NOT_YET_PROVEN_VALUE,
    source: "src/lib/athlete-houze/demand-crm.ts#CRM_METRICS",
    verifiedDate: VERIFIED,
    environment: "n/a",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Demand CRM metric — display as Not yet proven only.",
  },
  {
    id: "inv-nyp-lois",
    label: "Letters of intent",
    value: NOT_YET_PROVEN_VALUE,
    source: "src/lib/athlete-houze/demand-crm.ts#CRM_METRICS",
    verifiedDate: VERIFIED,
    environment: "n/a",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Do not invent LOIs.",
  },
  {
    id: "inv-nyp-pilot-requests",
    label: "Pilot requests",
    value: NOT_YET_PROVEN_VALUE,
    source: "src/lib/athlete-houze/demand-crm.ts#CRM_METRICS",
    verifiedDate: VERIFIED,
    environment: "n/a",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Demand CRM metric — Not yet proven.",
  },
  {
    id: "inv-nyp-discovery-interviews",
    label: "Discovery interviews",
    value: NOT_YET_PROVEN_VALUE,
    source: "src/lib/athlete-houze/demand-crm.ts#CRM_METRICS",
    verifiedDate: VERIFIED,
    environment: "n/a",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Real interviews may enter internal GTM proof only when non-demo recorded.",
  },
  {
    id: "inv-nyp-paid-conversions",
    label: "Paid profile conversions",
    value: NOT_YET_PROVEN_VALUE,
    source: "src/lib/athlete-houze/demand-crm.ts#CRM_METRICS",
    verifiedDate: VERIFIED,
    environment: "n/a",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "No payments in MVP shell.",
  },
  {
    id: "inv-nyp-qr-scans",
    label: "Event QR scans",
    value: NOT_YET_PROVEN_VALUE,
    source: "src/lib/athlete-houze/demand-crm.ts#CRM_METRICS",
    verifiedDate: VERIFIED,
    environment: "n/a",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Waitlist QR workflow is concept mock only.",
  },

  // ── Home InvestorSection ───────────────────────────────────────────────
  {
    id: "inv-home-tagline",
    label: "Home investor tagline",
    value: "The AI Growth Staff for the Modern Athlete",
    source: "src/components/investor/InvestorSection.tsx",
    verifiedDate: VERIFIED,
    environment: "workers.dev",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Brand/positioning headline.",
  },
  {
    id: SEED_ASK_CLAIM_ID,
    label: "Seed round ask",
    value: "~$300K",
    source: "src/components/investor/InvestorSection.tsx#The Ask",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes:
      "Fundraising ask only — not revenue, ARR, or customer traction. Do not present as traction.",
  },
  {
    id: "inv-home-est-2023",
    label: "Company established year",
    value: "EST. 2023",
    source: "src/components/investor/InvestorSection.tsx#footer",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Founding-year statement on home footer; keep until stronger primary source attached.",
  },
  {
    id: "inv-home-ask-use-of-funds",
    label: "Seed capital use narrative",
    value:
      "Seed capital to prove the Growth Sprint, build the Athlete Graph, and expand the growth engine stakeholder by stakeholder.",
    source: "src/components/investor/InvestorSection.tsx",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Use-of-funds narrative — not delivered outcomes.",
  },

  // ── Production / deploy capability ─────────────────────────────────────
  {
    id: "inv-prod-workers-dev",
    label: "Deploy status — workers.dev",
    value: "LIVE on workers.dev — safe to show investors",
    source: "SITE-HANDOFF.md; DEPLOYMENT.md; QA-REPORT.md",
    verifiedDate: "2026-07-07",
    environment: "workers.dev",
    proofType: "live_product",
    publicDisplayPermission: true,
    notes: "URL: https://athlete-houze.athlete-houze.workers.dev",
  },
  {
    id: "inv-prod-custom-domain",
    label: "Deploy status — athletehouze.com",
    value: NOT_YET_PROVEN_VALUE,
    source: "SITE-HANDOFF.md; QA-REPORT.md; DEPLOYMENT.md",
    verifiedDate: "2026-07-07",
    environment: "production",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Custom domain blocked by DNS conflict — do not share as live production.",
  },
  {
    id: "inv-prod-dashboard",
    label: "Production command center /dashboard",
    value: NOT_YET_PROVEN_VALUE,
    source: "docs/FOOTBALL_BETA_EXECUTION_STATUS.md; docs/FOOTBALL_BETA_COMPLETION_AUDIT.md",
    verifiedDate: "2026-07-13",
    environment: "workers.dev",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "GET /dashboard returns 500 in production status log — not investor-ready live.",
  },

  // ── Deck slide notYetProven gaps (public-safe gap labels) ───────────────
  {
    id: "inv-deck-nyp-agent-scale",
    label: "Deck gap — agent coverage at scale",
    value: NOT_YET_PROVEN_VALUE,
    source: "src/lib/pitch-deck/deck-slides.ts#1.notYetProven",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Slide alignment gap — keep in Not yet proven bucket.",
  },
  {
    id: "inv-deck-nyp-live-distribution",
    label: "Deck gap — live distribution integrations",
    value: NOT_YET_PROVEN_VALUE,
    source: "src/lib/pitch-deck/deck-slides.ts#10.notYetProven; get-investor-proof-summary.ts",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "No live distribution integrations.",
  },
  {
    id: "inv-deck-nyp-coach-validated-fit",
    label: "Deck gap — recruiting fit models validated with coaches",
    value: NOT_YET_PROVEN_VALUE,
    source: "src/lib/pitch-deck/deck-slides.ts#8.notYetProven",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "College Fit UI exists locally; coach validation at scale not proven.",
  },
  {
    id: "inv-deck-nyp-graph-network-effects",
    label: "Deck gap — Athlete Graph network effects",
    value: NOT_YET_PROVEN_VALUE,
    source: "src/lib/pitch-deck/deck-slides.ts#19.notYetProven",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Moat thesis awaiting density evidence.",
  },
  {
    id: "inv-deck-nyp-repeatable-revenue",
    label: "Deck gap — repeatable revenue beyond pilot",
    value: NOT_YET_PROVEN_VALUE,
    source: "src/lib/pitch-deck/deck-slides.ts#15.notYetProven",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "Never promote monetization slide as evidenced revenue.",
  },
  {
    id: "inv-deck-nyp-formal-compliance",
    label: "Deck gap — formal compliance certifications",
    value: NOT_YET_PROVEN_VALUE,
    source: "src/lib/pitch-deck/deck-slides.ts#17.notYetProven",
    verifiedDate: VERIFIED,
    environment: "docs",
    proofType: "still_validating",
    publicDisplayPermission: true,
    notes: "No NCAA/compliance certifications held or claimed.",
  },

  // ── Internal / operator-only (must stay non-public) ────────────────────
  {
    id: "inv-internal-proof-command-center",
    label: "Internal — command center built (static summary)",
    value: "Command center with AI Growth Staff orchestration (built)",
    source: "src/lib/pitch-deck/get-investor-proof-summary.ts#currentProof",
    verifiedDate: VERIFIED,
    environment: "local",
    proofType: "verified_internal_build",
    publicDisplayPermission: false,
    notes: "Dashboard surfaces; prod /dashboard unproven (500). Keep off public investor package until evidenced + stable.",
  },
  {
    id: "inv-internal-proof-passport-built",
    label: "Internal — passport with share links (built)",
    value: "Athlete Passport with momentum proof cards and share links (built)",
    source: "src/lib/pitch-deck/get-investor-proof-summary.ts#currentProof",
    verifiedDate: VERIFIED,
    environment: "local",
    proofType: "still_validating",
    publicDisplayPermission: false,
    notes: "Public package correctly labels passport as fictional mock; this stronger 'built' phrasing stays internal.",
  },
  {
    id: "inv-internal-proof-pilot-dashboard",
    label: "Internal — pilot proof dashboard",
    value: "Pilot proof dashboard with founding athlete wedge (built)",
    source: "src/lib/pitch-deck/get-investor-proof-summary.ts#currentProof; /dashboard/pilot-proof",
    verifiedDate: VERIFIED,
    environment: "local",
    proofType: "verified_internal_build",
    publicDisplayPermission: false,
    notes: "Operator/dashboard surface — not public traction.",
  },
  {
    id: "inv-internal-proof-gtm-dashboard",
    label: "Internal — GTM proof dashboard",
    value: "GTM proof dashboard with discovery and pipeline tracking (built)",
    source: "src/lib/pitch-deck/get-investor-proof-summary.ts#currentProof; /dashboard/gtm-proof",
    verifiedDate: VERIFIED,
    environment: "local",
    proofType: "verified_internal_build",
    publicDisplayPermission: false,
    notes: "Operator/dashboard surface — separate demo vs real before any public use.",
  },
  {
    id: "inv-internal-demo-pilot-price",
    label: "Demo seed — founding package offer price",
    value: "$299.00 (demo-seed offerPriceCents: 29900)",
    source: "src/lib/pilot-proof/seed-demo-pilot-proof.ts",
    verifiedDate: VERIFIED,
    environment: "local",
    proofType: "still_validating",
    publicDisplayPermission: false,
    notes: "Demo Walkthrough Data (Not Real Traction). Never public.",
  },
  {
    id: "inv-internal-demo-cohort-target",
    label: "Demo seed — cohort target athlete count",
    value: "25 (demo-seed targetAthleteCount)",
    source: "src/lib/pilot-proof/seed-demo-pilot-proof.ts",
    verifiedDate: VERIFIED,
    environment: "local",
    proofType: "still_validating",
    publicDisplayPermission: false,
    notes: "Demo walkthrough only — not cohort traction.",
  },
  {
    id: "inv-internal-demo-gtm-pipeline",
    label: "Demo seed — GTM pipeline dollar estimates",
    value: "Demo pipeline estimates ($15,000 / $5,000 / $2,500 cents-based seeds)",
    source: "src/lib/gtm-proof/seed-demo-gtm-proof.ts",
    verifiedDate: VERIFIED,
    environment: "local",
    proofType: "still_validating",
    publicDisplayPermission: false,
    notes: "Demo Walkthrough Data (Not Real Traction). Never public.",
  },
  {
    id: "inv-operator-contact-lake-count",
    label: "Operator — contact lake contact count",
    value: "680 contacts (operator tooling output)",
    source: "tools/football-contact-engine/outputs/output_counts.md",
    verifiedDate: "2026-07-10",
    environment: "operator_tooling",
    proofType: "verified_internal_build",
    publicDisplayPermission: false,
    notes: "Stale/operator metric — must never appear as investor traction or public contact count.",
  },
  {
    id: "inv-operator-contact-lake-orgs",
    label: "Operator — contact lake organization count",
    value: "156 organizations (operator tooling output)",
    source: "tools/football-contact-engine/outputs/output_counts.md",
    verifiedDate: "2026-07-10",
    environment: "operator_tooling",
    proofType: "verified_internal_build",
    publicDisplayPermission: false,
    notes: "Operator-only. Do not expose on investor surfaces.",
  },
  {
    id: "inv-operator-contact-lake-opportunities",
    label: "Operator — contact lake opportunity count",
    value: "24 opportunities (operator tooling output)",
    source: "tools/football-contact-engine/outputs/output_counts.md",
    verifiedDate: "2026-07-10",
    environment: "operator_tooling",
    proofType: "verified_internal_build",
    publicDisplayPermission: false,
    notes: "Operator-only. Do not expose on investor surfaces.",
  },
] as const satisfies readonly InvestorEvidenceClaim[];

const PROOF_TYPE_SET = new Set<string>(INVESTOR_PROOF_TYPES);
const ENV_SET = new Set<string>(INVESTOR_CLAIM_ENVIRONMENTS);

/** Public-display claims only (UI-safe subset for a future rebuild). */
export function getPublicInvestorClaims(): InvestorEvidenceClaim[] {
  return INVESTOR_EVIDENCE_CLAIMS.filter((c) => c.publicDisplayPermission);
}

export function getInvestorClaimById(
  id: string,
): InvestorEvidenceClaim | undefined {
  return INVESTOR_EVIDENCE_CLAIMS.find((c) => c.id === id);
}

export function getNonPublicInvestorClaims(): InvestorEvidenceClaim[] {
  return INVESTOR_EVIDENCE_CLAIMS.filter((c) => !c.publicDisplayPermission);
}

/**
 * Returns validation violations for the full registry schema.
 * Empty array = valid.
 */
export function validateInvestorEvidenceRegistry(): PublicClaimViolation[] {
  const violations: PublicClaimViolation[] = [];
  const seen = new Set<string>();

  for (const claim of INVESTOR_EVIDENCE_CLAIMS) {
    if (!claim.id?.trim()) {
      violations.push({ claimId: "(missing)", reason: "empty claim id" });
      continue;
    }
    if (seen.has(claim.id)) {
      violations.push({ claimId: claim.id, reason: "duplicate claim id" });
    }
    seen.add(claim.id);

    if (!claim.label?.trim()) {
      violations.push({ claimId: claim.id, reason: "empty label" });
    }
    if (!claim.value?.trim()) {
      violations.push({ claimId: claim.id, reason: "empty value" });
    }
    if (!claim.source?.trim()) {
      violations.push({ claimId: claim.id, reason: "empty source" });
    }
    if (!claim.verifiedDate?.trim()) {
      violations.push({ claimId: claim.id, reason: "empty verifiedDate" });
    }
    if (!claim.notes?.trim()) {
      violations.push({ claimId: claim.id, reason: "empty notes" });
    }
    if (!PROOF_TYPE_SET.has(claim.proofType)) {
      violations.push({
        claimId: claim.id,
        reason: `invalid proofType: ${claim.proofType}`,
      });
    }
    if (!ENV_SET.has(claim.environment)) {
      violations.push({
        claimId: claim.id,
        reason: `invalid environment: ${claim.environment}`,
      });
    }
  }

  return violations;
}

const TRACTION_DOLLAR_RE = /\$\s*\d[\d,]*(?:\.\d+)?[KkMmBb]?/;
const LARGE_STANDALONE_INT_RE = /\b([1-9]\d{2,})\b/;

/**
 * Guards public claims: sourced, permitted, no banned phrases,
 * no fabricated traction numbers / demo revenue (except seed ask).
 */
export function assertPublicClaimsPermitted(
  bannedPhrases: readonly string[] = [],
): PublicClaimViolation[] {
  const violations: PublicClaimViolation[] = [
    ...validateInvestorEvidenceRegistry(),
  ];

  for (const claim of getPublicInvestorClaims()) {
    if (!claim.source.trim() || !claim.verifiedDate.trim()) {
      violations.push({
        claimId: claim.id,
        reason: "public claim missing source or verifiedDate",
      });
    }

    const haystack = `${claim.label} ${claim.value} ${claim.notes}`.toLowerCase();
    for (const phrase of bannedPhrases) {
      if (haystack.includes(phrase.toLowerCase())) {
        violations.push({
          claimId: claim.id,
          reason: `contains banned phrase: ${phrase}`,
        });
      }
    }

    if (
      claim.id !== SEED_ASK_CLAIM_ID &&
      TRACTION_DOLLAR_RE.test(claim.value)
    ) {
      violations.push({
        claimId: claim.id,
        reason: "public claim contains `$` figure that is not the seed ask",
      });
    }

    const allowDocumentedNumber =
      claim.id === "inv-current-proof-ecosystem-14" ||
      claim.id === "inv-home-est-2023" ||
      claim.id === SEED_ASK_CLAIM_ID;

    if (
      !allowDocumentedNumber &&
      claim.value !== NOT_YET_PROVEN_VALUE &&
      LARGE_STANDALONE_INT_RE.test(claim.value)
    ) {
      const match = claim.value.match(LARGE_STANDALONE_INT_RE);
      if (match) {
        violations.push({
          claimId: claim.id,
          reason: `public claim has unsupported large integer: ${match[1]}`,
        });
      }
    }

    if (
      /\b680\b/.test(claim.value) ||
      /\bcontact lake\b/i.test(claim.value)
    ) {
      violations.push({
        claimId: claim.id,
        reason: "public claim must not expose contact lake counts",
      });
    }

    if (
      /demo-seed|offerPriceCents|isRevenueConfirmed/i.test(claim.value) ||
      /demo-seed|Not Real Traction/i.test(claim.label)
    ) {
      violations.push({
        claimId: claim.id,
        reason: "demo-seed metrics must not be publicDisplayPermission: true",
      });
    }
  }

  return violations;
}

/** Known operator / demo claim ids that must remain non-public. */
export const REQUIRED_NON_PUBLIC_CLAIM_IDS = [
  "inv-operator-contact-lake-count",
  "inv-operator-contact-lake-orgs",
  "inv-operator-contact-lake-opportunities",
  "inv-internal-demo-pilot-price",
  "inv-internal-demo-cohort-target",
  "inv-internal-demo-gtm-pipeline",
  "inv-internal-proof-pilot-dashboard",
  "inv-internal-proof-gtm-dashboard",
] as const;

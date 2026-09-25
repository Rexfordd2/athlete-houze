/**
 * Canonical Founding Athlete Pilot copy and capability labels.
 * Public marketing surface only — no participant data, prices, or partnerships.
 */

export const FOUNDING_PILOT_ROUTE = "/founding-athlete";

export const FOUNDING_PILOT_PUBLIC_LABEL = "Founding Athlete Pilot";

export const FOUNDING_PILOT_HERO_HEADLINE =
  "Turn recruiting information into a clear athlete action plan.";

export const FOUNDING_PILOT_HERO_SUPPORT =
  "The Founding Athlete Pilot connects Athlete Houze’s existing recruiting and portfolio-preview tools through a guided family session. It is a human-led conversation, not an application form and not a saved athlete membership.";

export type CapabilityStatus =
  | "Available now"
  | "Session-only"
  | "Human guided"
  | "Preview"
  | "Not connected"
  | "Planned"
  | "Disabled";

export const PILOT_JOURNEY_STEPS = [
  {
    step: 1,
    title: "Recruiting intake",
    status: "Session-only" as const,
    summary: "Capture the recruiting facts already available in a guided session.",
  },
  {
    step: 2,
    title: "College-fit exploration",
    status: "Available now" as const,
    summary: "Review college-fit signals from the public recruiting catalog.",
  },
  {
    step: 3,
    title: "Recruiting Board review",
    status: "Available now" as const,
    summary: "Walk the shortlist together and keep unknowns visible.",
  },
  {
    step: 4,
    title: "NILRoster Portfolio Preview",
    status: "Preview" as const,
    summary: "See how session evidence could organize into a professional identity preview.",
  },
  {
    step: 5,
    title: "Evidence and missing-proof review",
    status: "Human guided" as const,
    summary: "Identify what is evidenced, missing, or still unverified.",
  },
  {
    step: 6,
    title: "Parent explanation",
    status: "Human guided" as const,
    summary: "Translate the session into plain language for the family.",
  },
  {
    step: 7,
    title: "Manual next-action plan",
    status: "Human guided" as const,
    summary: "Leave with concrete next steps the family can execute manually.",
  },
] as const;

export const PILOT_DELIVERABLES = [
  "guided recruiting-fit session",
  "portfolio-readiness review",
  "evidence and missing-information breakdown",
  "parent-facing explanation",
  "manual action plan",
  "clear next-step recommendations",
] as const;

export const PILOT_AUDIENCE = [
  "High-school football athletes ages 13–17 with guardian participation",
  "Adult football athletes age 18+",
  "Parents who need clearer recruiting organization",
  "Athletes who have information but lack a structured next-action plan",
] as const;

export const PILOT_DOES_NOT = [
  "No scholarship guarantee",
  "No recruiting-interest prediction",
  "No automatic coach outreach",
  "No public profile",
  "No athlete-data saving",
  "No NIL deal execution",
] as const;

export const PILOT_PRIVACY_NOTICES = [
  "The current product demonstration is session-only.",
  "Athlete inputs are not saved by Athlete Houze, published, or shared with recruiters, coaches, sponsors, or the public.",
  "Refreshing or resetting clears the session.",
  "External email or scheduling providers do not inherit Athlete Houze session-only behavior.",
] as const;

export const PILOT_PRICING_COPY = [
  "Pilot scope and participation terms are discussed during the fit call.",
  "No payment is collected through this website.",
] as const;

export const PILOT_CAPABILITY_MATRIX: ReadonlyArray<{
  capability: string;
  status: CapabilityStatus;
  note: string;
}> = [
  {
    capability: "Guided recruiting + portfolio session tools",
    status: "Available now",
    note: "Existing session Recruiting Board, Command Center, and Portfolio Preview.",
  },
  {
    capability: "Session athlete inputs",
    status: "Session-only",
    note: "Stay in the browser tab; refresh or reset clears them.",
  },
  {
    capability: "Family facilitation and next-action plan",
    status: "Human guided",
    note: "Operator-led conversation after the tools are reviewed together.",
  },
  {
    capability: "NILRoster Portfolio Preview",
    status: "Preview",
    note: "Organizes session evidence only; not a saved or published profile.",
  },
  {
    capability: "External NILRoster / Vanta / GameSpeed / NIL Base / sponsor systems",
    status: "Not connected",
    note: "Planned product integrations are not live in this pilot.",
  },
  {
    capability: "Saved athlete profiles and uploads",
    status: "Disabled",
    note: "Private saving, uploads, publishing, sharing, outreach, and NIL execution stay off.",
  },
  {
    capability: "Checkout and membership billing",
    status: "Disabled",
    note: "No payment is collected through this website.",
  },
];

export const PILOT_FAQ: ReadonlyArray<{ question: string; answer: string }> = [
  {
    question: "Does my athlete need an account?",
    answer:
      "No. The pilot starts with a human-guided conversation and the free Opportunity Scan. A private athlete account is optional and separate from the pilot.",
  },
  {
    question: "Is the information saved?",
    answer:
      "No. Session inputs are not saved by Athlete Houze. Refreshing or resetting clears the demonstration.",
  },
  {
    question: "Can recruiters see the portfolio?",
    answer:
      "No. The Portfolio Preview is private to the current browser session and is not shared with recruiters, coaches, sponsors, or the public.",
  },
  {
    question: "Does Athlete Houze contact coaches?",
    answer:
      "No. Automated outreach is disabled. Families keep control of any manual outreach they choose to send themselves.",
  },
  {
    question: "Is this a scholarship evaluation?",
    answer:
      "No. Athlete Houze does not guarantee scholarships, predict recruiting interest, or evaluate athletic scholarships as a service outcome.",
  },
  {
    question: "What should we prepare?",
    answer:
      "Bring the recruiting facts you already have and questions about next actions. Do not send private athlete documents through this website — there is no application form here.",
  },
  {
    question: "Who should initiate the conversation?",
    answer:
      "For athletes ages 13–17, a parent or guardian must initiate. Adult athletes 18+ may initiate themselves. The under-13 path is unavailable for this pilot.",
  },
  {
    question: "What happens after the pilot?",
    answer:
      "You leave with a manual next-action plan and a clearer view of missing proof. Any continued service is discussed separately; membership checkout is not activated on this site.",
  },
];

export const UNCONNECTED_PRODUCTS = [
  "Vanta",
  "GameSpeed",
  "NIL Base",
  "external NILRoster",
  "sponsor discovery",
  "school partnership network",
] as const;

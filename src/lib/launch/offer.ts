export const OPPORTUNITY_SCAN = {
  name: "Athlete Opportunity Scan",
  priceCents: 0,
  durationMinutes: "3–5",
  route: "/opportunity-scan",
  startRoute: "/opportunity-scan",
  footballOnly: true,
  requiredInputs: [
    "Football position",
    "Graduation year",
    "Geography and level preferences",
  ],
  optionalInputs: ["Film status", "GPA range", "Recruiting goals"],
} as const;

export const PROOF_SPRINT = {
  name: "Founding Athlete Proof Sprint",
  priceCents: 15_000,
  priceLabel: "$150 one-time · in person",
  deliveryHours: 72,
  route: "/proof-sprint",
  packageKey: "founding-athlete-proof-sprint",
  deliverables: [
    "One persistent Athlete Graph",
    "A manually checked recruiting FitMap and shortlist",
    "A 14-day action plan",
    "A recruiting-proof and content checklist",
    "A parent summary",
    "A 20-minute review",
  ],
} as const;

/** First-team cohort uses existing access control with complimentary (comped) payment status. */
export const COMPLIMENTARY_TEAM_ACCESS = {
  label: "Complimentary team case",
  paymentStatus: "comped",
  paymentRequired: false,
  clockTrigger:
    "The 72-hour clock starts when required intake and consent are complete and an operator accepts the complimentary team case into available capacity.",
} as const;

export const PROHIBITED_PROMISES = [
  "Scholarships",
  "Roster spots",
  "Coach contact",
  "NIL deals",
  "Athletic improvement",
  "Income",
] as const;

/** Planned consulting. It is not included in the free product or the 20-minute review. */
export const CONSULTING = {
  priceCentsPerHour: 6_500,
  priceLabel: "$65/hour",
  paymentCollection: "in_person",
  includedWithProofSprint: false,
} as const;

export const PRICE_TEST_GATE = {
  currentPriceCents: 15_000,
  nextPriceCents: 19_900,
  minimumPaidAthletes: 25,
  refundRateMustBeBelow: 0.07,
  requiredOnTimeDeliveryRate: 1,
} as const;

export const GUIDED_BETA_LABEL = "Guided beta";


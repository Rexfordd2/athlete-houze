export const OPPORTUNITY_SCAN = {
  name: "Athlete Opportunity Scan",
  priceCents: 0,
  durationMinutes: "3–5",
  route: "/opportunity-scan",
  startRoute: "/football",
} as const;

export const PROOF_SPRINT = {
  name: "Founding Athlete Proof Sprint",
  priceCents: 14_900,
  priceLabel: "$149 one-time",
  deliveryHours: 72,
  route: "/proof-sprint",
  deliverables: [
    "One persistent Athlete Graph",
    "A manually checked recruiting FitMap and shortlist",
    "A 14-day action plan",
    "A recruiting-proof and content checklist",
    "A parent summary",
    "A 20-minute review",
  ],
} as const;

export const PROHIBITED_PROMISES = [
  "Scholarships",
  "Roster spots",
  "Coach contact",
  "NIL deals",
  "Athletic improvement",
  "Income",
] as const;

export const PRICE_TEST_GATE = {
  currentPriceCents: 14_900,
  nextPriceCents: 19_900,
  minimumPaidAthletes: 25,
  refundRateMustBeBelow: 0.07,
  requiredOnTimeDeliveryRate: 1,
} as const;

export const GUIDED_BETA_LABEL = "Guided beta";


import type { RecruiterTarget } from "./types";
import { HUMAN_REVIEW_DRAFT_LABEL } from "./safety";

export const RECRUITER_SAFETY_NOTE =
  "Fictional demo institutions for UI mock only. MVP uses public institutional directories — not private contact scraping.";

export const CONFIDENCE_SCORE_LEGEND = [
  { range: "80–100", meaning: "Verified public staff directory within 30 days" },
  { range: "60–79", meaning: "Public page found; verification due soon" },
  { range: "40–59", meaning: "Institutional reference only; confirm before use" },
  { range: "Below 40", meaning: "Exploratory — not ready for outreach drafts" },
];

export const DEMO_RECRUITER_TARGETS: RecruiterTarget[] = [
  {
    id: "t1",
    institutionName: "North Valley University",
    division: "FCS",
    conference: "Big Sky (fictional)",
    fitTier: "strong",
    positionNeeds: ["Slot WR", "YAC specialist"],
    publicContactTypes: ["Recruiting coordinator page", "Official football staff directory"],
    sourceType: "Public athletic department listing",
    sourceUrl: "https://example.edu/athletics/staff-directory-placeholder",
    consentStatus: "public-directory-only",
    lastVerified: "demo-not-verified",
    lastVerifiedLabel: "Demo — not live verified",
    confidenceScore: 82,
    outreachTask: `Draft introduction email for human review — ${HUMAN_REVIEW_DRAFT_LABEL}`,
    followUpStatus: "draft-ready",
  },
  {
    id: "t2",
    institutionName: "Riverside State College",
    division: "FBS",
    conference: "Sun Belt (fictional)",
    fitTier: "moderate",
    positionNeeds: ["WR", "All-purpose"],
    publicContactTypes: ["Football operations contact form", "Camp registration page"],
    sourceType: "Published camp URL",
    sourceUrl: "https://example.edu/athletics/camp-registration-placeholder",
    consentStatus: "no-direct-contact",
    lastVerified: "demo-not-verified",
    lastVerifiedLabel: "Demo — not live verified",
    confidenceScore: 68,
    outreachTask: `Add to fit research board — ${HUMAN_REVIEW_DRAFT_LABEL}`,
    followUpStatus: "not-started",
  },
  {
    id: "t3",
    institutionName: "Lakeview Technical Institute",
    division: "NAIA",
    conference: "Heart of America (fictional)",
    fitTier: "explore",
    positionNeeds: ["WR"],
    publicContactTypes: ["Admissions athletics liaison page"],
    sourceType: "Institutional athletics overview",
    sourceUrl: "https://example.edu/athletics/overview-placeholder",
    consentStatus: "public-directory-only",
    lastVerified: "demo-not-verified",
    lastVerifiedLabel: "Demo — not live verified",
    confidenceScore: 45,
    outreachTask: `Monitor roster needs — ${HUMAN_REVIEW_DRAFT_LABEL}`,
    followUpStatus: "human-review",
  },
];

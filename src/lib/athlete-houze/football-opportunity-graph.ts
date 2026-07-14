/**
 * Static subset of Football Opportunity Graph data for Next.js Recruiter Map preview.
 *
 * Full CSV exports live at: tools/football-contact-engine/outputs/
 * Import via --export-google-sheets or --export-nil-roster.
 */

export type OpportunityLevelFilter =
  | "college"
  | "high_school"
  | "youth_flag"
  | "adult_recreational"
  | "semi_pro"
  | "international";

export type ContactVerificationStatus =
  | "verified_current"
  | "verified_recent"
  | "needs_recheck"
  | "fallback_only"
  | "manual_review"
  | "stale"
  | "do_not_use";

export type FootballOpportunityPreview = {
  id: string;
  organizationName: string;
  opportunityLevel: OpportunityLevelFilter;
  footballType: "tackle" | "flag" | "both";
  contactType: string;
  bestContactPathType: string;
  sourceUrl: string;
  sourceOfficial: boolean;
  confidence: number;
  confidenceLabel: "high" | "medium" | "low";
  contactAllowed: boolean;
  verificationStatus: ContactVerificationStatus;
  contactPriority: "primary" | "secondary" | "fallback" | "do_not_use";
  lastVerifiedAt: string;
  lastVerifiedLabel: string;
  recheckNeeded: boolean;
  notes: string;
  warnings: string;
};

export const VERIFICATION_STATUS_LABELS: Record<
  ContactVerificationStatus,
  { label: string; tone: "emerald" | "electric" | "amber" | "muted" | "rose" }
> = {
  verified_current: { label: "Verified current", tone: "emerald" },
  verified_recent: { label: "Verified recent", tone: "electric" },
  needs_recheck: { label: "Recheck needed", tone: "amber" },
  fallback_only: { label: "Fallback only", tone: "amber" },
  manual_review: { label: "Manual review", tone: "amber" },
  do_not_use: { label: "Do not use", tone: "rose" },
  stale: { label: "Stale", tone: "rose" },
};

export const RECRUITER_MAP_COPY = {
  contactLakeNote:
    "We collect broad public football contacts, then rank what is safe and useful for athletes.",
  athleteReadyNote:
    "Every source-linked contact is stored, but only verified paths are recommended.",
  fallbackNote:
    "Fallback contacts are available when a better recruiting path is not found.",
  rankingNote:
    "Contacts are ranked by usefulness and recency. Verify before use.",
  draftNote:
    "No email is sent. Drafts are copy-only and should be personalized.",
  bestPathLabel: "Best Available Contact Path",
  verificationLabel: "Contact Verification Status",
  contactLakeTitle: "Complete Contact Lake",
  contactLakeSubtitle: "Every public source-linked football contact collected",
  athleteReadyTitle: "Athlete Ready Contacts",
  athleteReadySubtitle: "Verified and ranked contacts safe for athlete outreach planning",
};

export const FOOTBALL_OPPORTUNITY_GRAPH_DISCLAIMER =
  "Verified Public Football Contacts — verify source before outreach. No email is sent.";

export const FOOTBALL_OPPORTUNITY_INDIVIDUAL_OUTREACH =
  "Individual outreach only. This is not a spam list.";

export const FOOTBALL_OPPORTUNITY_NO_GUARANTEES =
  "No roster spots, replies, offers, or tryouts are guaranteed.";

export function confidenceLabelFromScore(score: number): "high" | "medium" | "low" {
  if (score >= 80) return "high";
  if (score >= 70) return "medium";
  return "low";
}

export const FOOTBALL_OPPORTUNITY_GRAPH_CTA = {
  title: "Football Opportunity Graph",
  subtitle:
    "Complete Contact Lake + Athlete Ready Contacts across college, high school, youth/flag, adult/rec, semi-pro, and international pathways.",
  dataPath: "tools/football-contact-engine/outputs/",
  importNote:
    "Import athlete boards from tools/football-contact-engine/outputs/athlete_best_25_targets.csv or google_sheets_urgent_athlete_board.csv",
  contactLakePath: "tools/football-contact-engine/outputs/contact_lake_all_contacts.csv",
  athleteReadyPath: "tools/football-contact-engine/outputs/athlete_ready_verified_contacts.csv",
};

export const OPPORTUNITY_LEVEL_FILTERS: { id: OpportunityLevelFilter; label: string }[] = [
  { id: "college", label: "College" },
  { id: "high_school", label: "High School" },
  { id: "youth_flag", label: "Youth/Flag" },
  { id: "adult_recreational", label: "Adult/Recreational" },
  { id: "semi_pro", label: "Semi-Pro" },
  { id: "international", label: "International" },
];

/** Source-linked starter preview — excludes stale / do-not-use rows */
export const FOOTBALL_OPPORTUNITY_PREVIEW: FootballOpportunityPreview[] = [
  {
    id: "fog-ua",
    organizationName: "University of Alabama",
    opportunityLevel: "college",
    footballType: "tackle",
    contactType: "Football staff directory",
    bestContactPathType: "staff_directory",
    sourceUrl: "https://rolltide.com/sports/football/roster/coaches",
    sourceOfficial: true,
    confidence: 85,
    confidenceLabel: "high",
    contactAllowed: true,
    verificationStatus: "fallback_only",
    contactPriority: "fallback",
    lastVerifiedAt: "2026-07-07",
    lastVerifiedLabel: "Fallback staff directory — verify named coach before outreach",
    recheckNeeded: false,
    notes: "Official public athletics staff page",
    warnings: "Prefer recruiting coordinator or position coach when listed",
  },
  {
    id: "fog-osu",
    organizationName: "Ohio State University",
    opportunityLevel: "college",
    footballType: "tackle",
    contactType: "Recruiting page",
    bestContactPathType: "recruiting_questionnaire",
    sourceUrl: "https://ohiostatebuckeyes.com/sports/football/recruits",
    sourceOfficial: true,
    confidence: 82,
    confidenceLabel: "high",
    contactAllowed: true,
    verificationStatus: "verified_recent",
    contactPriority: "primary",
    lastVerifiedAt: "2026-07-07",
    lastVerifiedLabel: "Verified recent — recheck within 90 days",
    recheckNeeded: false,
    notes: "Official recruiting questionnaire pathway",
    warnings: "",
  },
  {
    id: "fog-cif",
    organizationName: "California Interscholastic Federation",
    opportunityLevel: "high_school",
    footballType: "tackle",
    contactType: "State association contact",
    bestContactPathType: "general_athletics",
    sourceUrl: "https://www.cifstate.org/contact-us",
    sourceOfficial: true,
    confidence: 78,
    confidenceLabel: "medium",
    contactAllowed: true,
    verificationStatus: "fallback_only",
    contactPriority: "fallback",
    lastVerifiedAt: "2026-07-07",
    lastVerifiedLabel: "Fallback association contact — find school athletics page",
    recheckNeeded: false,
    notes: "Use for school/district athletics page discovery",
    warnings: RECRUITER_MAP_COPY.fallbackNote,
  },
  {
    id: "fog-uiltx",
    organizationName: "UIL Texas Football",
    opportunityLevel: "high_school",
    footballType: "tackle",
    contactType: "Transfer policy reference",
    bestContactPathType: "general_athletics",
    sourceUrl: "https://www.uiltexas.org/football/info",
    sourceOfficial: true,
    confidence: 75,
    confidenceLabel: "medium",
    contactAllowed: true,
    verificationStatus: "fallback_only",
    contactPriority: "fallback",
    lastVerifiedAt: "2026-07-07",
    lastVerifiedLabel: "Fallback only — association-level reference",
    recheckNeeded: false,
    notes: "Association-level — not direct athlete contact",
    warnings: RECRUITER_MAP_COPY.fallbackNote,
  },
  {
    id: "fog-nflflag",
    organizationName: "NFL FLAG",
    opportunityLevel: "youth_flag",
    footballType: "flag",
    contactType: "League registration",
    bestContactPathType: "league_registration",
    sourceUrl: "https://nflflag.com/pages/leagues",
    sourceOfficial: true,
    confidence: 88,
    confidenceLabel: "high",
    contactAllowed: true,
    verificationStatus: "verified_recent",
    contactPriority: "primary",
    lastVerifiedAt: "2026-07-07",
    lastVerifiedLabel: "Verified recent",
    recheckNeeded: false,
    notes: "Official youth/adult flag league finder",
    warnings: "",
  },
  {
    id: "fog-popwarner",
    organizationName: "Pop Warner",
    opportunityLevel: "youth_flag",
    footballType: "tackle",
    contactType: "League finder",
    bestContactPathType: "league_registration",
    sourceUrl: "https://www.popwarner.com/LeagueFinder.aspx",
    sourceOfficial: true,
    confidence: 80,
    confidenceLabel: "high",
    contactAllowed: true,
    verificationStatus: "verified_recent",
    contactPriority: "primary",
    lastVerifiedAt: "2026-07-07",
    lastVerifiedLabel: "Verified recent",
    recheckNeeded: false,
    notes: "Youth tackle league registration",
    warnings: "",
  },
  {
    id: "fog-sea-parks",
    organizationName: "Seattle Parks and Recreation",
    opportunityLevel: "adult_recreational",
    footballType: "flag",
    contactType: "Adult sports registration",
    bestContactPathType: "league_registration",
    sourceUrl: "https://www.seattle.gov/parks",
    sourceOfficial: true,
    confidence: 70,
    confidenceLabel: "medium",
    contactAllowed: true,
    verificationStatus: "needs_recheck",
    contactPriority: "secondary",
    lastVerifiedAt: "2026-07-07",
    lastVerifiedLabel: "Recheck needed — confirm seasonal offerings",
    recheckNeeded: true,
    notes: "Verify seasonal flag offerings",
    warnings: "Recheck before outreach",
  },
  {
    id: "fog-sf-storm",
    organizationName: "Sioux Falls Storm",
    opportunityLevel: "semi_pro",
    footballType: "tackle",
    contactType: "Team contact form",
    bestContactPathType: "team_contact_form",
    sourceUrl: "https://www.siouxfallsstorm.com/contact",
    sourceOfficial: true,
    confidence: 72,
    confidenceLabel: "medium",
    contactAllowed: true,
    verificationStatus: "verified_recent",
    contactPriority: "primary",
    lastVerifiedAt: "2026-07-07",
    lastVerifiedLabel: "Verified recent",
    recheckNeeded: false,
    notes: "Semi-pro indoor/arena pathway",
    warnings: "",
  },
  {
    id: "fog-az-rattlers",
    organizationName: "Arizona Rattlers",
    opportunityLevel: "semi_pro",
    footballType: "tackle",
    contactType: "Front office contact",
    bestContactPathType: "team_contact_form",
    sourceUrl: "https://www.azrattlers.com/contact",
    sourceOfficial: true,
    confidence: 74,
    confidenceLabel: "medium",
    contactAllowed: true,
    verificationStatus: "verified_recent",
    contactPriority: "primary",
    lastVerifiedAt: "2026-07-07",
    lastVerifiedLabel: "Verified recent",
    recheckNeeded: false,
    notes: "Indoor arena football",
    warnings: "",
  },
  {
    id: "fog-ifaf",
    organizationName: "IFAF Member Federations",
    opportunityLevel: "international",
    footballType: "both",
    contactType: "Federation directory",
    bestContactPathType: "league_registration",
    sourceUrl: "https://www.americanfootball.sport/member-federations",
    sourceOfficial: true,
    confidence: 80,
    confidenceLabel: "high",
    contactAllowed: true,
    verificationStatus: "verified_recent",
    contactPriority: "primary",
    lastVerifiedAt: "2026-07-07",
    lastVerifiedLabel: "Verified recent",
    recheckNeeded: false,
    notes: "International tackle and flag pathways",
    warnings: "",
  },
  {
    id: "fog-elf",
    organizationName: "European League of Football",
    opportunityLevel: "international",
    footballType: "tackle",
    contactType: "Team directory",
    bestContactPathType: "staff_directory",
    sourceUrl: "https://www.europeanleague.football/en/teams",
    sourceOfficial: true,
    confidence: 76,
    confidenceLabel: "medium",
    contactAllowed: true,
    verificationStatus: "fallback_only",
    contactPriority: "fallback",
    lastVerifiedAt: "2026-07-07",
    lastVerifiedLabel: "Fallback team directory",
    recheckNeeded: false,
    notes: "International club/league opportunities",
    warnings: RECRUITER_MAP_COPY.fallbackNote,
  },
  {
    id: "fog-spring",
    organizationName: "The Spring League",
    opportunityLevel: "semi_pro",
    footballType: "tackle",
    contactType: "Developmental tryout pathway",
    bestContactPathType: "camps_tryout_form",
    sourceUrl: "https://thespringleague.com/",
    sourceOfficial: true,
    confidence: 68,
    confidenceLabel: "low",
    contactAllowed: true,
    verificationStatus: "needs_recheck",
    contactPriority: "secondary",
    lastVerifiedAt: "2026-07-07",
    lastVerifiedLabel: "Recheck needed before outreach",
    recheckNeeded: true,
    notes: "Developmental pro showcase — no guarantee of roster spot",
    warnings: "Verify tryout dates on official site",
  },
];

/** Athlete-ready preview — excludes stale / do-not-use rows */
export const ATHLETE_READY_PREVIEW: FootballOpportunityPreview[] = FOOTBALL_OPPORTUNITY_PREVIEW.filter(
  (row) => row.verificationStatus !== "do_not_use" && row.verificationStatus !== "stale",
);

/** Complete Contact Lake preview — includes fallback and manual review, excludes do-not-use */
export const CONTACT_LAKE_PREVIEW: FootballOpportunityPreview[] = [
  ...FOOTBALL_OPPORTUNITY_PREVIEW,
  {
    id: "fog-lake-fallback",
    organizationName: "Sample State University (fallback)",
    opportunityLevel: "college" as const,
    footballType: "tackle" as const,
    contactType: "General athletics contact",
    bestContactPathType: "general_athletics",
    sourceUrl: "https://example.edu/athletics/contact",
    sourceOfficial: true,
    confidence: 55,
    confidenceLabel: "low" as const,
    contactAllowed: true,
    verificationStatus: "fallback_only" as const,
    contactPriority: "fallback" as const,
    lastVerifiedAt: "2026-07-07",
    lastVerifiedLabel: "Fallback — stored in Contact Lake, not primary recommendation",
    recheckNeeded: false,
    notes: "General athletics fallback stored in Complete Contact Lake",
    warnings: RECRUITER_MAP_COPY.fallbackNote,
  },
  {
    id: "fog-lake-manual",
    organizationName: "Regional Flag League (manual review)",
    opportunityLevel: "youth_flag" as const,
    footballType: "flag" as const,
    contactType: "League registration page",
    bestContactPathType: "flag_league_registration",
    sourceUrl: "https://example.org/flag/register",
    sourceOfficial: true,
    confidence: 60,
    confidenceLabel: "medium" as const,
    contactAllowed: false,
    verificationStatus: "manual_review" as const,
    contactPriority: "secondary" as const,
    lastVerifiedAt: "2026-07-07",
    lastVerifiedLabel: "Manual review — stored in lake, not athlete-ready",
    recheckNeeded: true,
    notes: "Stored in Complete Contact Lake pending manual verification",
    warnings: "Not recommended until verified",
  },
].filter((row) => row.verificationStatus !== "do_not_use");

const RECOMMENDED_STATUSES = new Set<ContactVerificationStatus>([
  "verified_current",
  "verified_recent",
  "needs_recheck",
  "fallback_only",
  "manual_review",
]);

export function filterOpportunityPreview(
  level: OpportunityLevelFilter | "all",
): FootballOpportunityPreview[] {
  const rows = ATHLETE_READY_PREVIEW.filter(
    (row) => row.verificationStatus !== "do_not_use" && row.verificationStatus !== "stale" && RECOMMENDED_STATUSES.has(row.verificationStatus),
  );
  if (level === "all") return rows;
  return rows.filter((row) => row.opportunityLevel === level);
}

export function filterContactLakePreview(
  level: OpportunityLevelFilter | "all",
): FootballOpportunityPreview[] {
  const rows = CONTACT_LAKE_PREVIEW.filter((row) => row.verificationStatus !== "do_not_use");
  if (level === "all") return rows;
  return rows.filter((row) => row.opportunityLevel === level);
}

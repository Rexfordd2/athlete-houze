/**
 * Static subset of Football Opportunity Graph data for Next.js Recruiting Board preview.
 * Operator contact exports are maintained offline — client copy uses opaque labels only.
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
  /** Division / governing body label — set for generated college registry rows. */
  divisionLabel?: string;
  /** Two-letter US state, when the registry records one. */
  state?: string;
  conference?: string;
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
  dataPath: "Operator contact export (offline)",
  importNote:
    "Import athlete boards from the operator Athlete-ready export or urgent board export (operator tooling only).",
  contactLakePath: "Operator contact lake export",
  athleteReadyPath: "Athlete-ready verified contacts export",
};

export const OPPORTUNITY_LEVEL_FILTERS: { id: OpportunityLevelFilter; label: string }[] = [
  { id: "college", label: "College" },
  { id: "high_school", label: "High School" },
  { id: "youth_flag", label: "Youth/Flag" },
  { id: "adult_recreational", label: "Adult/Recreational" },
  { id: "semi_pro", label: "Semi-Pro" },
  { id: "international", label: "International" },
];

/**
 * Hand-maintained non-college pathways. Every sourceUrl was re-checked on
 * 2026-08-09 via `npx tsx scripts/revalidate-opportunity-graph.ts`; rows whose
 * organization stopped operating or whose source stopped resolving were removed
 * rather than left in place as fiction.
 *
 * Removed 2026-08-09:
 * - European League of Football — site returns HTTP 402 "Deployment Paused".
 * - The Spring League — domain resolves but serves an empty page; league defunct.
 */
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
    lastVerifiedAt: "2026-08-09",
    lastVerifiedLabel: "Fallback staff directory — verify named coach before outreach",
    recheckNeeded: false,
    notes: "Official public athletics staff page",
    warnings: "Prefer recruiting coordinator or position coach when listed",
    divisionLabel: "NCAA Division I FBS",
    state: "AL",
    conference: "Southeastern Conference",
  },
  {
    id: "fog-osu",
    organizationName: "Ohio State University",
    opportunityLevel: "college",
    footballType: "tackle",
    contactType: "Football staff directory",
    bestContactPathType: "staff_directory",
    sourceUrl: "https://ohiostatebuckeyes.com/sports/football/coaches/",
    sourceOfficial: true,
    confidence: 82,
    confidenceLabel: "high",
    contactAllowed: true,
    verificationStatus: "verified_current",
    contactPriority: "primary",
    lastVerifiedAt: "2026-08-09",
    lastVerifiedLabel: "Verified current — official coaching staff page",
    recheckNeeded: false,
    notes: "Official football coaching staff directory",
    warnings: "The former /football/recruits questionnaire path now 404s — use the staff page",
    divisionLabel: "NCAA Division I FBS",
    state: "OH",
    conference: "Big Ten Conference",
  },
  {
    id: "fog-cif",
    organizationName: "California Interscholastic Federation",
    opportunityLevel: "high_school",
    footballType: "tackle",
    contactType: "State association contact",
    bestContactPathType: "general_athletics",
    sourceUrl: "https://www.cifstate.org/",
    sourceOfficial: true,
    confidence: 78,
    confidenceLabel: "medium",
    contactAllowed: true,
    verificationStatus: "fallback_only",
    contactPriority: "fallback",
    lastVerifiedAt: "2026-08-09",
    lastVerifiedLabel: "Fallback association contact — find school athletics page",
    recheckNeeded: false,
    notes: "Use for school/district athletics page discovery",
    warnings: RECRUITER_MAP_COPY.fallbackNote,
    state: "CA",
  },
  {
    id: "fog-uiltx",
    organizationName: "UIL Texas Football",
    opportunityLevel: "high_school",
    footballType: "tackle",
    contactType: "Transfer policy reference",
    bestContactPathType: "general_athletics",
    sourceUrl: "https://www.uiltexas.org/football",
    sourceOfficial: true,
    confidence: 75,
    confidenceLabel: "medium",
    contactAllowed: true,
    verificationStatus: "fallback_only",
    contactPriority: "fallback",
    lastVerifiedAt: "2026-08-09",
    lastVerifiedLabel: "Fallback only — association-level reference",
    recheckNeeded: false,
    notes: "Association-level — not direct athlete contact",
    warnings: RECRUITER_MAP_COPY.fallbackNote,
    state: "TX",
  },
  {
    id: "fog-nflflag",
    organizationName: "NFL FLAG",
    opportunityLevel: "youth_flag",
    footballType: "flag",
    contactType: "League registration",
    bestContactPathType: "league_registration",
    sourceUrl: "https://nflflag.com/",
    sourceOfficial: true,
    confidence: 88,
    confidenceLabel: "high",
    contactAllowed: true,
    verificationStatus: "verified_current",
    contactPriority: "primary",
    lastVerifiedAt: "2026-08-09",
    lastVerifiedLabel: "Verified current",
    recheckNeeded: false,
    notes: "Official youth/adult flag league finder",
    warnings: "Use the league finder on the official site — the old /pages/leagues path 404s",
  },
  {
    id: "fog-popwarner",
    organizationName: "Pop Warner",
    opportunityLevel: "youth_flag",
    footballType: "tackle",
    contactType: "League finder",
    bestContactPathType: "league_registration",
    sourceUrl: "https://www.popwarner.com/",
    sourceOfficial: true,
    confidence: 80,
    confidenceLabel: "high",
    contactAllowed: true,
    verificationStatus: "verified_current",
    contactPriority: "primary",
    lastVerifiedAt: "2026-08-09",
    lastVerifiedLabel: "Verified current",
    recheckNeeded: false,
    notes: "Youth tackle and flag league registration",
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
    lastVerifiedAt: "2026-08-09",
    lastVerifiedLabel: "Recheck needed — confirm seasonal offerings",
    recheckNeeded: true,
    notes: "Verify seasonal flag offerings",
    warnings: "Seasonal programming changes — confirm the current session before planning",
    state: "WA",
  },
  {
    id: "fog-sf-storm",
    organizationName: "Sioux Falls Storm",
    opportunityLevel: "semi_pro",
    footballType: "tackle",
    contactType: "Official team site",
    bestContactPathType: "team_contact_form",
    sourceUrl: "https://siouxfallsstorm.com/",
    sourceOfficial: true,
    confidence: 72,
    confidenceLabel: "medium",
    contactAllowed: true,
    verificationStatus: "verified_current",
    contactPriority: "primary",
    lastVerifiedAt: "2026-08-09",
    lastVerifiedLabel: "Verified current",
    recheckNeeded: false,
    notes: "Semi-pro indoor/arena pathway",
    warnings: "The former /contact path 404s — use the contact link on the official site",
    state: "SD",
  },
  {
    id: "fog-az-rattlers",
    organizationName: "Arizona Rattlers",
    opportunityLevel: "semi_pro",
    footballType: "tackle",
    contactType: "Official team site",
    bestContactPathType: "team_contact_form",
    sourceUrl: "https://www.azrattlers.com/",
    sourceOfficial: true,
    confidence: 74,
    confidenceLabel: "medium",
    contactAllowed: true,
    verificationStatus: "verified_current",
    contactPriority: "primary",
    lastVerifiedAt: "2026-08-09",
    lastVerifiedLabel: "Verified current",
    recheckNeeded: false,
    notes: "Indoor arena football",
    warnings: "",
    state: "AZ",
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
    verificationStatus: "verified_current",
    contactPriority: "primary",
    lastVerifiedAt: "2026-08-09",
    lastVerifiedLabel: "Verified current",
    recheckNeeded: false,
    notes: "International tackle and flag pathways",
    warnings: "",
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
    organizationName: "Auburn University",
    opportunityLevel: "college" as const,
    footballType: "tackle" as const,
    contactType: "General athletics contact",
    bestContactPathType: "general_athletics",
    sourceUrl: "https://auburntigers.com/",
    sourceOfficial: true,
    confidence: 55,
    confidenceLabel: "low" as const,
    contactAllowed: true,
    verificationStatus: "fallback_only" as const,
    contactPriority: "fallback" as const,
    lastVerifiedAt: "2026-08-09",
    lastVerifiedLabel: "Fallback — stored in Contact Lake, not primary recommendation",
    recheckNeeded: false,
    notes: "Registry has an official athletics page but no verified football recruiting path",
    warnings: RECRUITER_MAP_COPY.fallbackNote,
    divisionLabel: "NCAA Division I FBS",
    state: "AL",
    conference: "Southeastern Conference",
  },
  {
    id: "fog-lake-manual",
    organizationName: "California Community College Athletic Association football",
    opportunityLevel: "college" as const,
    footballType: "tackle" as const,
    contactType: "Conference football directory",
    bestContactPathType: "general_athletics",
    sourceUrl: "https://3c2asports.org/sports/fball/index",
    sourceOfficial: true,
    confidence: 60,
    confidenceLabel: "medium" as const,
    contactAllowed: false,
    verificationStatus: "manual_review" as const,
    contactPriority: "secondary" as const,
    lastVerifiedAt: "2026-08-09",
    lastVerifiedLabel: "Manual review — stored in lake, not athlete-ready",
    recheckNeeded: true,
    notes: "Conference-level football directory used to locate member college programs",
    warnings: "Conference-level only — find the individual college athletics page before contact",
    state: "CA",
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

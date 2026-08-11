/**
 * Adapts the generated public college registry into Football Opportunity Graph
 * rows so the public Recruiting Board and the deterministic public preview read
 * from one shape.
 *
 * Source of truth: `public-college-catalog.generated.ts`, produced by
 * `npx tsx scripts/build-public-college-catalog.ts` from the canonical
 * football-contact-engine program registry. Every row's official source was
 * re-checked over HTTP before it was written.
 */

import {
  PUBLIC_COLLEGE_CATALOG,
  PUBLIC_COLLEGE_CATALOG_CHECKED_AT,
  type PublicCollegeCatalogEntry,
} from "./public-college-catalog.generated";
import type {
  ContactVerificationStatus,
  FootballOpportunityPreview,
} from "./football-opportunity-graph";

/**
 * Evidence strength recorded by the registry, mapped to the athlete-facing
 * verification vocabulary already used across the board.
 */
const READINESS_TO_VERIFICATION: Record<
  string,
  {
    status: ContactVerificationStatus;
    priority: FootballOpportunityPreview["contactPriority"];
    confidence: number;
    label: string;
    note: string;
    warning: string;
  }
> = {
  verified_recruiting_questionnaire: {
    status: "verified_current",
    priority: "primary",
    confidence: 88,
    label: "Verified current — official recruiting questionnaire",
    note: "The program publishes a recruiting questionnaire you can complete yourself",
    warning: "",
  },
  verified_staff_directory: {
    status: "verified_current",
    priority: "primary",
    confidence: 82,
    label: "Verified current — official football staff directory",
    note: "The program publishes a football staff directory naming its coaching staff",
    warning: "Identify the recruiting coordinator or your position coach before reaching out",
  },
  verified_football_page: {
    status: "fallback_only",
    priority: "fallback",
    confidence: 70,
    label: "Fallback — official football program page only",
    note: "The program has an official football page, but no separate recruiting or staff path was confirmed",
    warning:
      "No dedicated recruiting path confirmed — look for a questionnaire or staff page on the official site",
  },
};

function toOpportunity(entry: PublicCollegeCatalogEntry): FootballOpportunityPreview {
  const meta =
    READINESS_TO_VERIFICATION[entry.readiness] ??
    READINESS_TO_VERIFICATION.verified_football_page;

  const recheckNeeded = Boolean(
    entry.recheckAfter && entry.recheckAfter < PUBLIC_COLLEGE_CATALOG_CHECKED_AT,
  );

  const where = [entry.state, entry.conference].filter(Boolean).join(" · ");

  return {
    id: entry.id,
    organizationName: entry.organizationName,
    opportunityLevel: "college",
    footballType: entry.footballType,
    contactType: entry.contactType,
    bestContactPathType: entry.bestContactPathType,
    sourceUrl: entry.sourceUrl,
    sourceOfficial: true,
    confidence: meta.confidence,
    confidenceLabel:
      meta.confidence >= 80 ? "high" : meta.confidence >= 70 ? "medium" : "low",
    contactAllowed: true,
    verificationStatus: meta.status,
    contactPriority: meta.priority,
    lastVerifiedAt: entry.sourceCheckedAt,
    lastVerifiedLabel: `${meta.label} (source re-checked ${entry.sourceCheckedAt})`,
    recheckNeeded,
    notes: where ? `${entry.divisionLabel} · ${where}. ${meta.note}` : `${entry.divisionLabel}. ${meta.note}`,
    warnings: meta.warning,
    divisionLabel: entry.divisionLabel,
    state: entry.state,
    conference: entry.conference,
  };
}

export const PUBLIC_COLLEGE_OPPORTUNITIES: FootballOpportunityPreview[] =
  PUBLIC_COLLEGE_CATALOG.map(toOpportunity);

export const PUBLIC_COLLEGE_OPPORTUNITY_COUNT = PUBLIC_COLLEGE_OPPORTUNITIES.length;

export { PUBLIC_COLLEGE_CATALOG_CHECKED_AT };

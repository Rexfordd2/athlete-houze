import type { RecruitingIntakeInput, RecruitingTarget } from "../types";
import { resolveActionablePath } from "./actionable-path";
import { classifyTargetPath } from "../athlete-action-state";
import { isSafeHttpUrl } from "../safety-gates";
import type {
  ApprovedAthleteEvidence,
  AthleteMessageContext,
  TargetMessageContext,
} from "./types";
import { formatTargetRegion } from "../target-board";

function emptyEvidence(): ApprovedAthleteEvidence {
  return {
    items: [],
    identity: {
      displayName: null,
      sport: null,
      primaryPosition: null,
      graduationYear: null,
      actualLocation: null,
    },
    approvedPassportShareUrl: null,
    approvedPassportSharePath: null,
    passportShareReviewRequired: false,
  };
}

function latestEvidenceValue(
  evidence: ApprovedAthleteEvidence,
  attributeKey: string,
): string | null {
  const fromMap = evidence.latestByKey?.[attributeKey]?.trim();
  if (fromMap) return fromMap;
  const item = evidence.items.find((row) => row.attributeKey === attributeKey);
  return item?.value?.trim() || null;
}

function pushFact(factIds: string[], id: string, value: string | null | undefined) {
  if (value?.trim()) factIds.push(id);
}

/**
 * Build trusted athlete context from session intake plus approved Graph facts.
 * Never invent measurables, awards, coaches, or contacts.
 * Omits DOB, home address, private phone/parent contacts, medical/financial data.
 * Preferred recruiting regions stay separate from actual location.
 */
export function buildAthleteMessageContext(
  intake: Partial<RecruitingIntakeInput> | null | undefined,
  evidence?: ApprovedAthleteEvidence | null,
): AthleteMessageContext {
  const facts = evidence ?? emptyEvidence();
  const filmUrl =
    latestEvidenceValue(facts, "film_url") ||
    intake?.filmLinkOptional?.trim() ||
    null;
  const profileUrl = intake?.profileLinkOptional?.trim() || null;
  const gpaValue = latestEvidenceValue(facts, "gpa_value");
  const gpaBand = latestEvidenceValue(facts, "gpa_band");
  const gpaScale = latestEvidenceValue(facts, "gpa_scale");
  const gpaWeighting = latestEvidenceValue(facts, "gpa_weighting");
  const gpa =
    [gpaValue, gpaScale ? `on ${gpaScale}` : null, gpaWeighting, gpaBand]
      .filter(Boolean)
      .join(" ") ||
    intake?.academicGpaOptional?.trim() ||
    null;
  const states = (intake?.statesRegions ?? []).map((s) => s.trim()).filter(Boolean);
  const desiredLevels = (intake?.desiredLevels ?? []).map((s) => s.trim()).filter(Boolean);
  const factIds: string[] = [];

  const displayName =
    evidence?.identity.displayName || intake?.athleteNameOptional?.trim() || null;
  const position =
    evidence?.identity.primaryPosition || intake?.position?.trim() || null;
  const graduationYear =
    evidence?.identity.graduationYear || intake?.gradYear?.trim() || null;
  const secondaryPosition = latestEvidenceValue(facts, "secondary_position");
  const currentSchoolTeam = latestEvidenceValue(facts, "current_school_team");
  const competitionLevel =
    latestEvidenceValue(facts, "competition_level") ||
    intake?.currentLevel?.trim() ||
    null;
  const academicInterests = latestEvidenceValue(facts, "academic_interests");
  const actualLocation = evidence?.identity.actualLocation || null;

  pushFact(factIds, "display_name", displayName);
  pushFact(factIds, "position", position);
  pushFact(factIds, "secondary_position", secondaryPosition);
  pushFact(factIds, "graduation_year", graduationYear);
  pushFact(factIds, "current_level", competitionLevel);
  pushFact(factIds, "current_school_team", currentSchoolTeam);
  pushFact(factIds, "gpa", gpa);
  pushFact(factIds, "academic_interests", academicInterests);
  pushFact(factIds, "film_url", filmUrl);
  pushFact(factIds, "profile_url", profileUrl);
  if (desiredLevels.length) factIds.push("desired_level");
  if (states.length) factIds.push("preferred_region");
  pushFact(factIds, "actual_location", actualLocation);
  if (intake?.notes) factIds.push("athlete_notes");
  if (intake?.countryPreference) factIds.push("country_preference");
  if (intake?.footballType) factIds.push("football_type");
  if (intake?.urgency) factIds.push("urgency");
  if (evidence?.approvedPassportShareUrl) factIds.push("passport_share");

  const notes = intake?.notes?.trim() || null;
  let schemePreferences: string | null = null;
  if (notes) {
    const schemeMatch = notes.match(
      /\b(air[- ]?raid|west coast|spread|pro[- ]?style|3-4|4-3|multiple)\b/i,
    );
    if (schemeMatch) schemePreferences = schemeMatch[0];
  }

  const measurables: string[] = [];
  const accomplishments: string[] = [];
  const strengths: string[] = [];
  const evidenceIds: string[] = [];
  for (const item of evidence?.items ?? []) {
    evidenceIds.push(item.id);
    const label = [item.label, item.value, item.unit].filter(Boolean).join(" ");
    if (
      item.attributeKey === "height_in" ||
      item.attributeKey === "weight_lb" ||
      item.attributeKey === "forty_yard_s" ||
      item.attributeKey === "vertical_jump_in" ||
      item.attributeKey === "competition_stat"
    ) {
      measurables.push(
        `${label}${item.observedAt ? ` (${item.observedAt.slice(0, 10)})` : ""} · ${item.verificationStatus}`,
      );
      factIds.push(`measurable_${item.id}`);
    } else if (item.attributeKey === "award_name") {
      accomplishments.push(`${item.value} · ${item.verificationStatus}`);
      factIds.push(`accomplishment_${item.id}`);
    } else if (item.attributeKey === "athlete_strength") {
      strengths.push(item.value);
      factIds.push(`strength_${item.id}`);
    }
  }

  return {
    displayName,
    position,
    secondaryPosition,
    sport: evidence?.identity.sport || intake?.footballType?.trim() || null,
    graduationYear,
    currentLevel: competitionLevel,
    currentSchoolTeam,
    gpaOrBand: gpa,
    state: actualLocation || states[0] || null,
    actualLocation,
    statesRegions: states,
    countryPreference: intake?.countryPreference?.trim() || null,
    footballType: intake?.footballType?.trim() || null,
    radiusMiles:
      typeof intake?.radiusMiles === "number" && Number.isFinite(intake.radiusMiles)
        ? intake.radiusMiles
        : null,
    urgency: intake?.urgency?.trim() || null,
    desiredLevels,
    verifiedMeasurables: measurables,
    filmUrl: filmUrl && isSafeHttpUrl(filmUrl) ? filmUrl : null,
    profileUrl: profileUrl && isSafeHttpUrl(profileUrl) ? profileUrl : null,
    verifiedAccomplishments: accomplishments,
    selectedStrengths: strengths,
    athleteNotes: notes,
    desiredLevel: desiredLevels[0] ?? null,
    schemePreferences,
    communicationVoice: null,
    factIds,
    approvedPassportShareUrl: evidence?.approvedPassportShareUrl ?? null,
    passportShareReviewRequired: Boolean(evidence?.passportShareReviewRequired),
    academicInterests,
    approvedEvidenceIds: evidenceIds,
  };
}

export function buildTargetMessageContext(
  target: RecruitingTarget,
): TargetMessageContext {
  const path = resolveActionablePath(target);
  const pathClass = classifyTargetPath(target);
  const url = path.destinationUrl;
  const factIds: string[] = ["school_name"];
  if (target.opportunityLevel) factIds.push("level");
  if (target.whyThisTarget || target.fitReason) factIds.push("fit");
  if (url) factIds.push("destination_url");
  if (target.pathwayType) factIds.push("pathway");

  let location: string | null = null;
  try {
    const region = formatTargetRegion(target);
    location = region && region !== "Region not listed" ? region : null;
  } catch {
    location = null;
  }
  if (location) factIds.push("location");

  return {
    schoolName: target.organizationName,
    readableLevel: target.opportunityLevel || target.targetTier || "Unknown level",
    location,
    officialFootballUrl:
      pathClass === "official_program" && url ? url : null,
    officialStaffDirectory:
      pathClass === "staff_directory" && url ? url : null,
    officialQuestionnaire:
      pathClass === "questionnaire" && url ? url : null,
    conference: null,
    verifiedFitExplanation:
      (target.whyThisTarget || target.fitReason || target.whyRecommended || "").trim() ||
      null,
    geographicFit: location
      ? `Program region listed as ${location}`
      : null,
    contactReadinessStatus: path.contactReadinessLabel,
    destinationType: path.destinationType,
    destinationUrl: url,
    actionable: path.actionable,
    pathwayType: target.pathwayType?.trim() || null,
    riskWarning: target.riskWarning?.trim() || null,
    missingProof: target.missingProof?.trim() || null,
    recheckAfter: target.recheckAfter?.trim() || null,
    factIds,
  };
}

export function missingAthleteFacts(ctx: AthleteMessageContext): string[] {
  const missing: string[] = [];
  if (!ctx.displayName) missing.push("Add your preferred display name.");
  if (!ctx.position) missing.push("Add your position.");
  if (!ctx.graduationYear) missing.push("Add your graduation year.");
  if (!ctx.filmUrl && !ctx.profileUrl) {
    missing.push("Add a verified film or profile link.");
  }
  if (!ctx.gpaOrBand) missing.push("Add GPA or academic band when available.");
  if (!ctx.desiredLevel) missing.push("Confirm your desired competitive level.");
  return missing;
}

export function contextToApprovedFactStrings(
  athlete: AthleteMessageContext,
  target: TargetMessageContext,
): string[] {
  const facts: string[] = [];
  const push = (label: string, value: string | null | undefined) => {
    if (value?.trim()) facts.push(`${label}: ${value.trim()}`);
  };
  push("Name", athlete.displayName);
  push("Position", athlete.position);
  push("Graduation year", athlete.graduationYear);
  push("Current level", athlete.currentLevel);
  push("GPA", athlete.gpaOrBand);
  push("Actual location", athlete.actualLocation);
  push("Preferred regions", athlete.statesRegions.join(", ") || null);
  push("Current school/team", athlete.currentSchoolTeam);
  push("Academic interests", athlete.academicInterests);
  push("Secondary position", athlete.secondaryPosition);
  for (const measurable of athlete.verifiedMeasurables) {
    facts.push(`Measurable: ${measurable}`);
  }
  for (const accomplishment of athlete.verifiedAccomplishments) {
    facts.push(`Accomplishment: ${accomplishment}`);
  }
  for (const strength of athlete.selectedStrengths) {
    facts.push(`Strength: ${strength}`);
  }
  push("Passport", athlete.approvedPassportShareUrl);
  if (athlete.statesRegions.length > 1) {
    push("Regions", athlete.statesRegions.join(", "));
  }
  push("Country preference", athlete.countryPreference);
  push("Football type", athlete.footballType);
  push("Film", athlete.filmUrl);
  push("Profile", athlete.profileUrl);
  push("Notes", athlete.athleteNotes);
  push("Desired level", athlete.desiredLevel);
  push("Scheme preference (athlete-stated)", athlete.schemePreferences);
  push("School", target.schoolName);
  push("Level", target.readableLevel);
  push("Location", target.location);
  push("Fit", target.verifiedFitExplanation);
  push("Destination", target.destinationUrl);
  push("Pathway", target.pathwayType);
  return facts;
}

/** Minimize payload sent to the model for a given operation. */
export function minimizeContextForAi(input: {
  athlete: AthleteMessageContext;
  target: TargetMessageContext;
}): { athlete: AthleteMessageContext; target: TargetMessageContext } {
  const { athlete, target } = input;
  return {
    athlete: {
      ...athlete,
      athleteNotes: athlete.athleteNotes?.slice(0, 400) ?? null,
      // Never include private contact / medical / financial — not present on this type
    },
    target: {
      ...target,
      // Contact readiness is for path UX, not competitive proof — keep label only
    },
  };
}

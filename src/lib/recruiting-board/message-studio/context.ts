import type { RecruitingIntakeInput, RecruitingTarget } from "../types";
import { resolveActionablePath } from "./actionable-path";
import { classifyTargetPath } from "../athlete-action-state";
import { isSafeHttpUrl } from "../safety-gates";
import type { AthleteMessageContext, TargetMessageContext } from "./types";
import { formatTargetRegion } from "../target-board";

/**
 * Build trusted athlete context from session intake only.
 * Never invent measurables, awards, coaches, or contacts.
 * Omits DOB, home address, private phone/parent contacts, medical/financial data.
 */
export function buildAthleteMessageContext(
  intake: Partial<RecruitingIntakeInput> | null | undefined,
): AthleteMessageContext {
  const filmUrl = intake?.filmLinkOptional?.trim() || null;
  const profileUrl = intake?.profileLinkOptional?.trim() || null;
  const gpa = intake?.academicGpaOptional?.trim() || null;
  const states = (intake?.statesRegions ?? []).map((s) => s.trim()).filter(Boolean);
  const desiredLevels = (intake?.desiredLevels ?? []).map((s) => s.trim()).filter(Boolean);
  const factIds: string[] = [];

  if (intake?.athleteNameOptional) factIds.push("display_name");
  if (intake?.position) factIds.push("position");
  if (intake?.gradYear) factIds.push("graduation_year");
  if (intake?.currentLevel) factIds.push("current_level");
  if (gpa) factIds.push("gpa");
  if (filmUrl) factIds.push("film_url");
  if (profileUrl) factIds.push("profile_url");
  if (desiredLevels.length) factIds.push("desired_level");
  if (states.length) factIds.push("state");
  if (intake?.notes) factIds.push("athlete_notes");
  if (intake?.countryPreference) factIds.push("country_preference");
  if (intake?.footballType) factIds.push("football_type");
  if (intake?.urgency) factIds.push("urgency");

  // Detect optional scheme hints only from athlete notes (never invent)
  const notes = intake?.notes?.trim() || null;
  let schemePreferences: string | null = null;
  if (notes) {
    const schemeMatch = notes.match(
      /\b(air[- ]?raid|west coast|spread|pro[- ]?style|3-4|4-3|multiple)\b/i,
    );
    if (schemeMatch) schemePreferences = schemeMatch[0];
  }

  return {
    displayName: intake?.athleteNameOptional?.trim() || null,
    position: intake?.position?.trim() || null,
    graduationYear: intake?.gradYear?.trim() || null,
    currentLevel: intake?.currentLevel?.trim() || null,
    gpaOrBand: gpa,
    state: states[0] ?? null,
    statesRegions: states,
    countryPreference: intake?.countryPreference?.trim() || null,
    footballType: intake?.footballType?.trim() || null,
    radiusMiles:
      typeof intake?.radiusMiles === "number" && Number.isFinite(intake.radiusMiles)
        ? intake.radiusMiles
        : null,
    urgency: intake?.urgency?.trim() || null,
    desiredLevels,
    verifiedMeasurables: [],
    filmUrl: filmUrl && isSafeHttpUrl(filmUrl) ? filmUrl : null,
    profileUrl: profileUrl && isSafeHttpUrl(profileUrl) ? profileUrl : null,
    verifiedAccomplishments: [],
    selectedStrengths: [],
    athleteNotes: notes,
    desiredLevel: desiredLevels[0] ?? null,
    schemePreferences,
    communicationVoice: null,
    factIds,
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
  push("State", athlete.state);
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

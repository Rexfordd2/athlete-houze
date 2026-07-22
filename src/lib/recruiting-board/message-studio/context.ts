import type { RecruitingIntakeInput, RecruitingTarget } from "../types";
import { resolveActionablePath } from "./actionable-path";
import { classifyTargetPath } from "../athlete-action-state";
import { isSafeHttpUrl } from "../safety-gates";
import type { AthleteMessageContext, TargetMessageContext } from "./types";

/**
 * Build trusted athlete context from session intake only.
 * Never invent measurables, awards, coaches, or contacts.
 */
export function buildAthleteMessageContext(
  intake: Partial<RecruitingIntakeInput> | null | undefined,
): AthleteMessageContext {
  const filmUrl = intake?.filmLinkOptional?.trim() || null;
  const profileUrl = intake?.profileLinkOptional?.trim() || null;
  const gpa = intake?.academicGpaOptional?.trim() || null;
  const factIds: string[] = [];

  if (intake?.athleteNameOptional) factIds.push("display_name");
  if (intake?.position) factIds.push("position");
  if (intake?.gradYear) factIds.push("graduation_year");
  if (intake?.currentLevel) factIds.push("current_level");
  if (gpa) factIds.push("gpa");
  if (filmUrl) factIds.push("film_url");
  if (profileUrl) factIds.push("profile_url");
  if (intake?.desiredLevels?.length) factIds.push("desired_level");
  if (intake?.notes) factIds.push("athlete_notes");

  return {
    displayName: intake?.athleteNameOptional?.trim() || null,
    position: intake?.position?.trim() || null,
    graduationYear: intake?.gradYear?.trim() || null,
    currentLevel: intake?.currentLevel?.trim() || null,
    gpaOrBand: gpa,
    state: intake?.statesRegions?.[0]?.trim() || null,
    verifiedMeasurables: [],
    filmUrl: filmUrl && isSafeHttpUrl(filmUrl) ? filmUrl : null,
    profileUrl: profileUrl && isSafeHttpUrl(profileUrl) ? profileUrl : null,
    verifiedAccomplishments: [],
    selectedStrengths: [],
    athleteNotes: intake?.notes?.trim() || null,
    desiredLevel: intake?.desiredLevels?.[0]?.trim() || null,
    schemePreferences: null,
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

  return {
    schoolName: target.organizationName,
    readableLevel: target.opportunityLevel || target.targetTier || "Unknown level",
    location: null,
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
    geographicFit: null,
    contactReadinessStatus: path.contactReadinessLabel,
    destinationType: path.destinationType,
    destinationUrl: url,
    actionable: path.actionable,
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
  push("Film", athlete.filmUrl);
  push("Profile", athlete.profileUrl);
  push("Notes", athlete.athleteNotes);
  push("Desired level", athlete.desiredLevel);
  push("School", target.schoolName);
  push("Level", target.readableLevel);
  push("Fit", target.verifiedFitExplanation);
  push("Destination", target.destinationUrl);
  return facts;
}

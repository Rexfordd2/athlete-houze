import { isSafeHttpUrl } from "@/lib/recruiting-board/safety-gates";
import {
  asTrimmed,
  blockedByGuardian,
  factorResult,
  intersectNormalized,
  isVerifiedStatus,
  latestVerifiedDate,
  normalizeToken,
  preferencesUsable,
  uniqueStrings,
  unknownFactor,
  yearsBetween,
} from "./factor";
import {
  FITMAP_DIMENSIONS,
  FITMAP_EVAL_CONTRACT_VERSION,
  FITMAP_EVAL_STALE_DAYS,
  type EvaluateFitMapInput,
  type FitMapEvaluationSnapshot,
  type FitMapFactorResult,
  type FitMapHardConstraint,
  type FitMapPreferenceInput,
  type FitMapProgramInput,
  type FitMapStaffInput,
  type FitMapSystemEvidenceInput,
} from "./types";

function sourceId(kind: string, id?: string | null): string[] {
  const trimmed = asTrimmed(id);
  return trimmed ? [`${kind}:${trimmed}`] : [];
}

function officialUrlSources(program?: FitMapProgramInput | null): string[] {
  if (!program) return [];
  return uniqueStrings(
    [
      program.officialAthleticsUrl,
      program.officialRosterUrl,
      program.officialStaffUrl,
    ].filter((url): url is string => Boolean(url && isSafeHttpUrl(url))),
  ).map((url) => `url:${url}`);
}

function preferenceLabel(preferences: FitMapPreferenceInput): string {
  const parts = [
    preferences.desiredLevels.join(", "),
    preferences.sportPositionPriorities.join(", "),
    preferences.geography.join(", "),
    preferences.intendedMajors.join(", "),
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "No stored FitMap preference";
}

function constraintValue(
  constraint: FitMapHardConstraint,
  program: FitMapProgramInput | null | undefined,
  schoolState: string,
): string | null {
  const field = normalizeToken(constraint.field);
  if (field === "division" || field === "level") return program?.division ?? null;
  if (field === "state") return schoolState || null;
  if (field === "sport") return program?.sport ?? null;
  if (field === "conference") return program?.conference ?? null;
  return null;
}

function evaluateHardConstraint(
  constraint: FitMapHardConstraint,
  program: FitMapProgramInput | null | undefined,
  schoolState: string,
): "pass" | "fail" | "unknown" {
  if (normalizeToken(constraint.field) === "max_distance_miles") {
    return "unknown";
  }
  const actual = constraintValue(constraint, program, schoolState);
  if (!actual) return "unknown";
  const allowed = constraint.values.map(normalizeToken);
  const token = normalizeToken(actual);
  if (constraint.op === "eq") {
    return allowed[0] === token ? "pass" : "fail";
  }
  return allowed.includes(token) ? "pass" : "fail";
}

function evaluateAthleticProof(input: EvaluateFitMapInput): FitMapFactorResult {
  const prefs = input.preferences;
  const proof = input.athleteProof;
  const program = input.program;
  const film = asTrimmed(proof?.filmUrl);
  const profile = asTrimmed(proof?.profileUrl);
  const hasProof = Boolean((film && isSafeHttpUrl(film)) || (profile && isSafeHttpUrl(profile)));
  const division = asTrimmed(program?.division) || asTrimmed(input.boardTarget?.opportunityLevel);
  const desired = prefs.desiredLevels;
  const sources = uniqueStrings([
    ...sourceId("preference_set", prefs.id),
    ...sourceId("program", program?.id),
    ...(film && isSafeHttpUrl(film) ? [`url:${film}`] : []),
    ...(profile && isSafeHttpUrl(profile) ? [`url:${profile}`] : []),
  ]);

  if (!hasProof) {
    return unknownFactor("athletic_proof", {
      explanation:
        "No verified athlete film or public profile link is stored. Athletic proof stays unknown — it is not treated as a fit.",
      athletePreferenceUsed: preferenceLabel(prefs),
      sourceIds: sources,
      missingInformation: ["Athlete film or public profile link"],
      nextVerificationAction: "Add a public film or profile link, then re-check this program.",
    });
  }
  if (!division) {
    return unknownFactor("athletic_proof", {
      explanation:
        "Athlete proof is stored, but this program has no verified division or opportunity level.",
      athletePreferenceUsed: desired.join(", ") || "Desired levels not listed",
      sourceIds: sources,
      lastVerifiedDate: latestVerifiedDate([program?.lastVerifiedAt, input.boardTarget?.lastVerifiedDate]),
      missingInformation: ["Program division or opportunity level"],
      nextVerificationAction: "Confirm the program’s current division on the official athletics page.",
    });
  }
  if (desired.length === 0) {
    return unknownFactor("athletic_proof", {
      explanation: "Athlete proof is stored, but no desired competition levels are listed.",
      athletePreferenceUsed: "Desired levels not listed",
      sourceIds: sources,
      lastVerifiedDate: latestVerifiedDate([program?.lastVerifiedAt]),
      missingInformation: ["Desired competition levels"],
      nextVerificationAction: "Record the levels you want to pursue, then re-evaluate.",
    });
  }
  const match = intersectNormalized(desired, [division]);
  if (match.length > 0) {
    return factorResult("athletic_proof", "aligned", {
      explanation: `Stored athlete proof can be compared to a listed ${division} program that matches a desired level.`,
      athletePreferenceUsed: desired.join(", "),
      sourceIds: sources,
      lastVerifiedDate: latestVerifiedDate([program?.lastVerifiedAt, input.boardTarget?.lastVerifiedDate]),
      confidence: "medium",
      nextVerificationAction: "Open the official athletics page and confirm current roster context.",
    });
  }
  return factorResult("athletic_proof", "conflict", {
    explanation: `Listed program level ${division} is outside the stored desired levels.`,
    athletePreferenceUsed: desired.join(", "),
    sourceIds: sources,
    lastVerifiedDate: latestVerifiedDate([program?.lastVerifiedAt, input.boardTarget?.lastVerifiedDate]),
    confidence: "medium",
    missingInformation: [],
    nextVerificationAction: "Confirm the program level on the official athletics page before changing your list.",
  });
}

function evaluateRosterOpportunity(input: EvaluateFitMapInput): FitMapFactorResult {
  const rosterUrl = asTrimmed(input.program?.officialRosterUrl);
  const position = asTrimmed(input.athleteProof?.position) || input.preferences.sportPositionPriorities[0] || "";
  const sources = uniqueStrings([
    ...sourceId("program", input.program?.id),
    ...(rosterUrl && isSafeHttpUrl(rosterUrl) ? [`url:${rosterUrl}`] : []),
  ]);
  return unknownFactor("roster_position_opportunity", {
    explanation:
      "Roster need and playing-time opportunity are not stored as verified facts. A roster URL or position preference is not an opening.",
    athletePreferenceUsed: position || "Position not listed",
    sourceIds: sources,
    lastVerifiedDate: latestVerifiedDate([input.program?.lastVerifiedAt]),
    missingInformation: [
      "Current roster depth by position",
      "Verified position-group need",
    ],
    nextVerificationAction: rosterUrl
      ? "Open the official roster page and record current depth before treating this as an opportunity."
      : "Find the official roster URL and verify current position-group depth.",
  });
}

function evaluateStaffStability(input: EvaluateFitMapInput, now: Date): FitMapFactorResult {
  const staff = input.staff ?? [];
  const verifiedActive = staff.filter(
    (row) => row.isActive && !row.endedOn && isVerifiedStatus(row.verificationStatus),
  );
  const sources = uniqueStrings([
    ...sourceId("program", input.program?.id),
    ...staff.flatMap((row) => sourceId("staff_tenure", row.id)),
    ...staff
      .map((row) => row.officialSourceUrl)
      .filter((url): url is string => Boolean(url && isSafeHttpUrl(url)))
      .map((url) => `url:${url}`),
  ]);
  const lastVerified = latestVerifiedDate([
    input.program?.lastVerifiedAt,
    ...staff.map((row) => row.lastVerifiedAt),
  ]);

  if (staff.length === 0) {
    return unknownFactor("coaching_staff_stability", {
      explanation: "No verified staff tenure records are stored for this program.",
      athletePreferenceUsed: "Staff stability preference not separately stored",
      sourceIds: sources,
      missingInformation: ["Verified coach/staff tenure"],
      nextVerificationAction: "Open the official staff directory and record current coaches with dates.",
    });
  }
  if (verifiedActive.length === 0) {
    return unknownFactor("coaching_staff_stability", {
      explanation:
        "Staff names exist, but none are verified and active. Unverified tenure stays unknown.",
      athletePreferenceUsed: "Staff stability preference not separately stored",
      sourceIds: sources,
      lastVerifiedDate: lastVerified,
      missingInformation: ["Verified active staff tenure"],
      nextVerificationAction: "Verify the official staff page and mark tenure dates current.",
    });
  }

  const leaders = verifiedActive.filter((row) => {
    const role = normalizeToken(row.role);
    return role.includes("head_coach") || role.includes("coordinator") || role === "hc";
  });
  const sample = leaders[0] ?? verifiedActive[0]!;
  const tenureYears = yearsBetween(sample.startedOn, now);
  if (tenureYears == null) {
    return unknownFactor("coaching_staff_stability", {
      explanation: "Active staff is verified, but start dates are missing so stability cannot be judged.",
      athletePreferenceUsed: "Staff stability preference not separately stored",
      sourceIds: sources,
      lastVerifiedDate: lastVerified,
      missingInformation: ["Staff start dates"],
      nextVerificationAction: "Record when the current staff started from the official directory.",
    });
  }
  if (tenureYears < 1) {
    return factorResult("coaching_staff_stability", "mixed", {
      explanation: `${sample.personIdentity} is verified active but started within the last year.`,
      athletePreferenceUsed: "Staff stability preference not separately stored",
      sourceIds: sources,
      lastVerifiedDate: lastVerified,
      confidence: "medium",
      nextVerificationAction: "Confirm whether this is a new staff and how that affects your plan.",
    });
  }
  return factorResult("coaching_staff_stability", "aligned", {
    explanation: `${sample.personIdentity} is verified active with more than a year of recorded tenure.`,
    athletePreferenceUsed: "Staff stability preference not separately stored",
    sourceIds: sources,
    lastVerifiedDate: lastVerified,
    confidence: "medium",
    nextVerificationAction: "Re-check the official staff directory before a visit or outreach draft.",
  });
}

function evaluateScheme(input: EvaluateFitMapInput): FitMapFactorResult {
  const evidence = input.systemEvidence ?? [];
  const wanted = uniqueStrings([
    ...input.preferences.sportPositionPriorities,
    asTrimmed(input.athleteProof?.position),
  ]);
  const sources = uniqueStrings([
    ...sourceId("preference_set", input.preferences.id),
    ...evidence.flatMap((row) => [
      ...sourceId("system_evidence", row.id),
      ...row.sourceIds,
    ]),
  ]);
  const lastVerified = latestVerifiedDate(evidence.map((row) => row.lastVerifiedAt));

  if (wanted.length === 0) {
    return unknownFactor("scheme_role_usage", {
      explanation: "No stored position or scheme preference is available to compare.",
      athletePreferenceUsed: "Position or scheme preference not listed",
      sourceIds: sources,
      missingInformation: ["Athlete position or scheme preference"],
      nextVerificationAction: "Record your position and any scheme preferences, then re-evaluate.",
    });
  }
  if (evidence.length === 0) {
    return unknownFactor("scheme_role_usage", {
      explanation: "No declared, observed, or verified scheme evidence is stored for this program.",
      athletePreferenceUsed: wanted.join(", "),
      sourceIds: sources,
      missingInformation: ["Scheme or role-usage evidence"],
      nextVerificationAction: "Record scheme tags only from an official or reviewed source.",
    });
  }

  const usable = evidence.filter(
    (row) => row.evidenceClass !== "unverified" && row.evidenceClass !== "inferred",
  );
  if (usable.length === 0) {
    return unknownFactor("scheme_role_usage", {
      explanation:
        "Only unverified or inferred scheme notes exist. Inferred and unverified tags stay unknown.",
      athletePreferenceUsed: wanted.join(", "),
      sourceIds: sources,
      lastVerifiedDate: lastVerified,
      missingInformation: ["Verified or observed scheme evidence"],
      nextVerificationAction: "Review scheme notes against official or film-observed sources.",
    });
  }

  const tags = usable.flatMap((row) => [...row.schemeTags, ...row.formationPersonnelTags]);
  const hits = intersectNormalized(wanted, tags);
  const hasVerified = usable.some((row) => row.evidenceClass === "verified_feedback");
  if (hits.length === 0) {
    return factorResult("scheme_role_usage", "mixed", {
      explanation:
        "Scheme evidence is stored, but it does not mention the athlete’s stored position or scheme tags. That is not treated as a conflict without a hard constraint.",
      athletePreferenceUsed: wanted.join(", "),
      sourceIds: sources,
      lastVerifiedDate: lastVerified,
      confidence: "low",
      missingInformation: ["Role-usage evidence for this position"],
      nextVerificationAction: "Confirm how this position is used from official or film-observed notes.",
    });
  }
  if (hasVerified) {
    return factorResult("scheme_role_usage", "aligned", {
      explanation: `Verified scheme notes mention ${hits.join(", ")}.`,
      athletePreferenceUsed: wanted.join(", "),
      sourceIds: sources,
      lastVerifiedDate: lastVerified,
      confidence: "medium",
      nextVerificationAction: "Re-check the latest season’s usage before treating this as current.",
    });
  }
  return factorResult("scheme_role_usage", "mixed", {
    explanation:
      "Declared or observed scheme notes mention a stored preference, but they are not verified feedback.",
    athletePreferenceUsed: wanted.join(", "),
    sourceIds: sources,
    lastVerifiedDate: lastVerified,
    confidence: "low",
    nextVerificationAction: "Have a reviewer confirm the scheme notes against an official source.",
  });
}

function evaluateAcademic(input: EvaluateFitMapInput): FitMapFactorResult {
  const majors = input.preferences.intendedMajors;
  const academic = input.preferences.academicPriorities;
  const gpa = asTrimmed(input.athleteProof?.gpa);
  const used = [...academic, ...majors, gpa ? `GPA snapshot ${gpa}` : ""]
    .filter(Boolean)
    .join(", ");
  const schoolMajors = input.school?.intendedMajors?.filter(Boolean) ?? [];
  const admissionsUrl = asTrimmed(input.school?.admissionsUrl);
  const storedSchoolFacts = [
    schoolMajors.length ? `Stored majors: ${schoolMajors.join(", ")}` : "",
    admissionsUrl ? "Admissions page is stored." : "School admissions evidence is missing.",
    "Eligibility expectations are not stored as official evidence.",
  ].filter(Boolean);
  return unknownFactor("academic_alignment", {
    explanation: [
      gpa
        ? `Athlete GPA band on this session: ${gpa}.`
        : "Athlete GPA band is not stored on this session.",
      ...storedSchoolFacts,
      "FitMap does not estimate admissions probability.",
    ].join(" "),
    athletePreferenceUsed: used || "Academic preferences not listed",
    sourceIds: uniqueStrings([
      ...sourceId("preference_set", input.preferences.id),
      ...sourceId("program", input.program?.id),
      ...(input.program?.ipedsIdentifier ? [`ipeds:${input.program.ipedsIdentifier}`] : []),
      ...(input.school?.ipedsUnitid ? [`ipeds:${input.school.ipedsUnitid}`] : []),
    ]),
    lastVerifiedDate: latestVerifiedDate([input.program?.lastVerifiedAt, input.school?.lastVerifiedAt]),
    missingInformation: [
      admissionsUrl ? "" : "Official admissions confirmation",
      "Current eligibility expectations",
    ].filter(Boolean),
    nextVerificationAction: "Verify majors and academic requirements on the official school site.",
  });
}

function evaluateAffordability(input: EvaluateFitMapInput): FitMapFactorResult {
  const costMax = input.preferences.costMax;
  const net = input.school?.avgNetPrice;
  if (typeof net === "number" && Number.isFinite(net)) {
    return factorResult("affordability", "mixed", {
      explanation: `Published average net price is stored as $${Math.round(net).toLocaleString("en-US")}. This is not a scholarship or aid prediction.`,
      athletePreferenceUsed:
        costMax != null ? `Cost boundary ${costMax}` : "Cost boundary not listed",
      sourceIds: uniqueStrings([
        ...sourceId("preference_set", input.preferences.id),
        ...(input.school?.ipedsUnitid ? [`ipeds:${input.school.ipedsUnitid}`] : []),
      ]),
      lastVerifiedDate: latestVerifiedDate([input.school?.lastVerifiedAt]),
      confidence: "low",
      missingInformation: ["Current aid packaging for this athlete"],
      nextVerificationAction: "Confirm current net price and aid on the official school site.",
    });
  }
  return unknownFactor("affordability", {
    explanation:
      "No verified cost, aid, or net-price facts are stored on this program. A cost preference without program cost stays unknown.",
    athletePreferenceUsed:
      costMax != null ? `Cost boundary ${costMax}` : "Cost boundary not listed",
    sourceIds: sourceId("preference_set", input.preferences.id),
    missingInformation: ["Verified cost or aid range for this program"],
    nextVerificationAction: "Record official cost or aid facts from the school’s published pages.",
  });
}

function evaluateCampusLifestyle(input: EvaluateFitMapInput): FitMapFactorResult {
  const wanted = [input.preferences.campusSize, input.preferences.cityType, input.preferences.climate]
    .map(asTrimmed)
    .filter(Boolean);
  const city = asTrimmed(input.school?.city);
  const state = asTrimmed(input.school?.state);
  const locale = asTrimmed(input.school?.campusEnvironment);
  const enrollment = input.school?.studentPopulation;
  const stored = [
    city && state ? `${city}, ${state}` : city || state,
    locale ? `IPEDS locale ${locale}` : "",
    typeof enrollment === "number" ? `Undergraduate enrollment ${enrollment.toLocaleString("en-US")}` : "",
  ].filter(Boolean);
  if (stored.length > 0) {
    return factorResult("campus_lifestyle", "mixed", {
      explanation: `Stored campus facts: ${stored.join("; ")}. Lifestyle quality is not scored.`,
      athletePreferenceUsed: wanted.join(", ") || "Campus or lifestyle preference not listed",
      sourceIds: uniqueStrings([
        ...sourceId("preference_set", input.preferences.id),
        ...sourceId("school", input.program?.schoolId),
        ...(input.school?.ipedsUnitid ? [`ipeds:${input.school.ipedsUnitid}`] : []),
      ]),
      lastVerifiedDate: latestVerifiedDate([input.school?.lastVerifiedAt]),
      confidence: "low",
      missingInformation: ["Visit-verified lifestyle fit"],
      nextVerificationAction: "Confirm campus feel during an official visit.",
    });
  }
  return unknownFactor("campus_lifestyle", {
    explanation:
      "Campus size, city type, and climate are not stored as verified program facts. A city name is not enough.",
    athletePreferenceUsed: wanted.join(", ") || "Campus or lifestyle preference not listed",
    sourceIds: uniqueStrings([
      ...sourceId("preference_set", input.preferences.id),
      ...sourceId("school", input.program?.schoolId),
    ]),
    missingInformation: ["Verified campus size, city type, or climate"],
    nextVerificationAction: "Record campus and city facts from official school pages.",
  });
}

function evaluateTravel(input: EvaluateFitMapInput): FitMapFactorResult {
  const geography = input.preferences.geography;
  const homeState = asTrimmed(input.preferences.homeState);
  const programState = asTrimmed(input.school?.state) || asTrimmed(input.program?.schoolState);
  const sources = uniqueStrings([
    ...sourceId("preference_set", input.preferences.id),
    ...sourceId("school", input.program?.schoolId),
    ...sourceId("program", input.program?.id),
  ]);

  if (input.preferences.maxDistanceMiles != null && input.preferences.maxDistanceMiles > 0) {
    return unknownFactor("travel_distance", {
      explanation:
        "A mileage boundary is stored, but FitMap does not invent distance without verified coordinates for home and campus.",
      athletePreferenceUsed: `${input.preferences.maxDistanceMiles} mile boundary`,
      sourceIds: sources,
      missingInformation: ["Verified home and campus coordinates or driving distance"],
      nextVerificationAction: "Record a verified state match or measured distance before using mileage.",
    });
  }

  const stateTokens = uniqueStrings([homeState, ...geography].filter(Boolean));
  if (stateTokens.length === 0 || !programState) {
    return unknownFactor("travel_distance", {
      explanation: "Home geography or program state is missing, so travel fit stays unknown.",
      athletePreferenceUsed: geography.join(", ") || homeState || "Geography not listed",
      sourceIds: sources,
      missingInformation: ["Home state or region", "Program / school state"],
      nextVerificationAction: "Record your preferred states and the school’s official location.",
    });
  }

  const hits = intersectNormalized(stateTokens, [programState]);
  if (input.preferences.stayInState && hits.length === 0) {
    return factorResult("travel_distance", "conflict", {
      explanation: `Stay-in-state is stored, and the program state ${programState} is outside that list.`,
      athletePreferenceUsed: stateTokens.join(", "),
      sourceIds: sources,
      lastVerifiedDate: latestVerifiedDate([input.program?.lastVerifiedAt]),
      confidence: "medium",
      nextVerificationAction: "Confirm the campus state on the official school page.",
    });
  }
  if (hits.length > 0) {
    return factorResult("travel_distance", "aligned", {
      explanation: `Program state ${programState} matches a stored geography preference.`,
      athletePreferenceUsed: stateTokens.join(", "),
      sourceIds: sources,
      lastVerifiedDate: latestVerifiedDate([input.program?.lastVerifiedAt]),
      confidence: "medium",
      nextVerificationAction: "Confirm travel time and visit plans with your family.",
    });
  }
  return factorResult("travel_distance", "mixed", {
    explanation: `Program state ${programState} is listed, but it is not in the stored geography list.`,
    athletePreferenceUsed: stateTokens.join(", "),
    sourceIds: sources,
    lastVerifiedDate: latestVerifiedDate([input.program?.lastVerifiedAt]),
    confidence: "low",
    nextVerificationAction: "Decide whether this state is still in play, then update preferences.",
  });
}

function evaluateDevelopment(input: EvaluateFitMapInput): FitMapFactorResult {
  const staff = input.staff ?? [];
  const development = staff.filter((row) => {
    const role = normalizeToken(row.role);
    return role.includes("development") || role.includes("support");
  });
  const verified = development.filter((row) => isVerifiedStatus(row.verificationStatus));
  const sources = uniqueStrings([
    ...sourceId("preference_set", input.preferences.id),
    ...staff.flatMap((row) => sourceId("staff_tenure", row.id)),
  ]);
  const used = input.preferences.playingTimeDevelopment.join(", ") || "Development preference not listed";

  if (verified.length === 0) {
    return unknownFactor("development_support", {
      explanation:
        "No verified player-development or athlete-support staff role is stored. Playing time is never inferred.",
      athletePreferenceUsed: used,
      sourceIds: sources,
      missingInformation: ["Verified development or support staff role"],
      nextVerificationAction: "Confirm support staff from the official directory. Do not assume playing time.",
    });
  }
  return factorResult("development_support", "mixed", {
    explanation:
      "A verified development or support staff role is stored. That is support evidence, not a playing-time prediction.",
    athletePreferenceUsed: used,
    sourceIds: sources,
    lastVerifiedDate: latestVerifiedDate(verified.map((row) => row.lastVerifiedAt)),
    confidence: "low",
    nextVerificationAction: "Ask what development looks like for your position — do not treat this as playing time.",
  });
}

function evaluateEvidenceQuality(input: EvaluateFitMapInput): FitMapFactorResult {
  const program = input.program;
  const staff = input.staff ?? [];
  const evidence = input.systemEvidence ?? [];
  const seasons = input.seasons ?? [];
  const boardUrl = asTrimmed(input.boardTarget?.sourceUrl);
  const verifiedUrls = officialUrlSources(program);
  if (boardUrl && isSafeHttpUrl(boardUrl)) {
    if (isVerifiedStatus(input.boardTarget?.sourceVerification ?? "")) {
      verifiedUrls.push(`url:${boardUrl}`);
    }
  }
  const verifiedStaff = staff.filter((row) => isVerifiedStatus(row.verificationStatus));
  const verifiedSystem = evidence.filter((row) => row.evidenceClass === "verified_feedback");
  const verifiedSeasons = seasons.filter((row) => isVerifiedStatus(row.verificationStatus));
  const verifiedCount =
    verifiedUrls.length + verifiedStaff.length + verifiedSystem.length + verifiedSeasons.length;
  const sources = uniqueStrings([
    ...verifiedUrls,
    ...verifiedStaff.flatMap((row) => sourceId("staff_tenure", row.id)),
    ...verifiedSystem.flatMap((row) => sourceId("system_evidence", row.id)),
    ...verifiedSeasons.flatMap((row) => sourceId("program_season", row.id)),
    ...sourceId("program", program?.id),
  ]);
  const lastVerified = latestVerifiedDate([
    program?.lastVerifiedAt,
    input.boardTarget?.lastVerifiedDate,
    ...staff.map((row) => row.lastVerifiedAt),
    ...evidence.map((row) => row.lastVerifiedAt),
    ...seasons.map((row) => row.lastVerifiedAt),
  ]);
  const status = asTrimmed(input.boardTarget?.sourceVerification || program?.verificationStatus);
  const staleStatus =
    input.boardTarget?.stale === true ||
    status === "needs_recheck" ||
    status === "stale" ||
    status === "fallback_only";
  const datedCurrent = Boolean(lastVerified) && !staleStatus;

  if (verifiedCount === 0 || !datedCurrent) {
    return unknownFactor("evidence_quality", {
      explanation: staleStatus
        ? "Stored program evidence is stale or needs recheck, so evidence quality is not aligned."
        : "No dated current verification is stored. Missing verification dates stay unknown — not verified current.",
      athletePreferenceUsed: "Evidence quality does not use a preference",
      sourceIds: sources,
      lastVerifiedDate: lastVerified,
      missingInformation: ["Dated current official-source verification"],
      nextVerificationAction: "Open official athletics, roster, or staff pages and record verification dates.",
    });
  }
  if (verifiedCount === 1) {
    return factorResult("evidence_quality", "mixed", {
      explanation: "Only one verified source family is stored, so the reading is thin.",
      athletePreferenceUsed: "Evidence quality does not use a preference",
      sourceIds: sources,
      lastVerifiedDate: lastVerified,
      confidence: "low",
      missingInformation: ["Additional verified source families"],
      nextVerificationAction: "Add a second official source (roster, staff, or season record).",
    });
  }
  return factorResult("evidence_quality", "aligned", {
    explanation: `${verifiedCount} verified source families are stored. This is evidence coverage, not a prediction.`,
    athletePreferenceUsed: "Evidence quality does not use a preference",
    sourceIds: sources,
    lastVerifiedDate: lastVerified,
    confidence: "medium",
    nextVerificationAction: "Re-verify sources if this snapshot becomes stale.",
  });
}

function applyConstraints(
  factors: FitMapFactorResult[],
  input: EvaluateFitMapInput,
): FitMapFactorResult[] {
  const schoolState = asTrimmed(input.school?.state) || asTrimmed(input.program?.schoolState);
  const conflicts = input.preferences.hardConstraints
    .map((constraint) => ({
      constraint,
      result: evaluateHardConstraint(constraint, input.program, schoolState),
    }));

  const unknownConstraints = conflicts.filter((row) => row.result === "unknown");
  const failed = conflicts.filter((row) => row.result === "fail");

  return factors.map((factor) => {
    if (factor.dimension === "evidence_quality") return factor;
    if (failed.length > 0 && (factor.dimension === "athletic_proof" || factor.dimension === "travel_distance")) {
      const failedFields = failed.map((row) => row.constraint.field).join(", ");
      return factorResult(factor.dimension, "conflict", {
        explanation: `A hard constraint failed (${failedFields}). FitMap does not override hard constraints.`,
        athletePreferenceUsed: failedFields,
        sourceIds: factor.sourceIds,
        lastVerifiedDate: factor.lastVerifiedDate,
        confidence: "high",
        nextVerificationAction: "Confirm the constraint against the official program page.",
      });
    }
    if (unknownConstraints.length > 0 && factor.status === "aligned") {
      return unknownFactor(factor.dimension, {
        explanation:
          "A hard constraint cannot be checked because the program fact is missing. Missing constraint data stays unknown — not aligned.",
        athletePreferenceUsed: unknownConstraints.map((row) => row.constraint.field).join(", "),
        sourceIds: factor.sourceIds,
        lastVerifiedDate: factor.lastVerifiedDate,
        missingInformation: unknownConstraints.map(
          (row) => `Hard constraint field ${row.constraint.field}`,
        ),
        nextVerificationAction: "Fill the missing program fact before treating this factor as aligned.",
      });
    }
    return factor;
  });
}

/**
 * Deterministic FitMap evaluation. Missing facts stay unknown.
 * Never emits letter grades, traffic-light athlete grades, or an aggregate score.
 */
export function evaluateFitMap(input: EvaluateFitMapInput): FitMapEvaluationSnapshot {
  const now = input.now ?? new Date();
  const generatedAt = now.toISOString();
  const stale = new Date(now.getTime() + FITMAP_EVAL_STALE_DAYS * 24 * 60 * 60 * 1000);

  const prefsOk = preferencesUsable(input.preferences.guardianApprovalState);
  const evaluators: Record<
    (typeof FITMAP_DIMENSIONS)[number],
    () => FitMapFactorResult
  > = {
    athletic_proof: () => evaluateAthleticProof(input),
    roster_position_opportunity: () => evaluateRosterOpportunity(input),
    coaching_staff_stability: () => evaluateStaffStability(input, now),
    scheme_role_usage: () => evaluateScheme(input),
    academic_alignment: () => evaluateAcademic(input),
    affordability: () => evaluateAffordability(input),
    campus_lifestyle: () => evaluateCampusLifestyle(input),
    travel_distance: () => evaluateTravel(input),
    development_support: () => evaluateDevelopment(input),
    evidence_quality: () => evaluateEvidenceQuality(input),
  };

  const preferenceDimensions = new Set<(typeof FITMAP_DIMENSIONS)[number]>([
    "athletic_proof",
    "roster_position_opportunity",
    "scheme_role_usage",
    "academic_alignment",
    "affordability",
    "campus_lifestyle",
    "travel_distance",
    "development_support",
  ]);

  const factors = FITMAP_DIMENSIONS.map((dimension) => {
    if (!prefsOk && preferenceDimensions.has(dimension)) {
      return blockedByGuardian(dimension);
    }
    return evaluators[dimension]();
  });

  const constrained = prefsOk ? applyConstraints(factors, input) : factors;

  return {
    contractVersion: FITMAP_EVAL_CONTRACT_VERSION,
    generatedAt,
    staleAt: stale.toISOString(),
    targetId: input.boardTarget?.targetId ?? null,
    organizationName: input.boardTarget?.organizationName ?? null,
    factors: constrained,
  };
}

export function emptyPreferenceInput(
  overrides: Partial<FitMapPreferenceInput> = {},
): FitMapPreferenceInput {
  return {
    academicPriorities: [],
    sportPositionPriorities: [],
    geography: [],
    homeState: null,
    maxDistanceMiles: null,
    stayInState: false,
    climate: null,
    campusSize: null,
    cityType: null,
    costMax: null,
    faithCulturePreferences: [],
    playingTimeDevelopment: [],
    intendedMajors: [],
    hardConstraints: [],
    guardianApprovalState: "not_required",
    desiredLevels: [],
    ...overrides,
  };
}

export function preferencesFromIntake(intake: {
  position?: string;
  desiredLevels?: string[];
  statesRegions?: string[];
  radiusMiles?: number;
  academicGpaOptional?: string;
} | null | undefined): FitMapPreferenceInput {
  const geography = Array.isArray(intake?.statesRegions) ? intake.statesRegions.filter(Boolean) : [];
  const position = asTrimmed(intake?.position);
  return emptyPreferenceInput({
    sportPositionPriorities: position ? [position] : [],
    geography,
    homeState: geography.length === 1 ? geography[0] : null,
    maxDistanceMiles: typeof intake?.radiusMiles === "number" ? intake.radiusMiles : null,
    desiredLevels: Array.isArray(intake?.desiredLevels) ? intake.desiredLevels.filter(Boolean) : [],
  });
}

export function athleteProofFromIntake(intake: {
  position?: string;
  filmLinkOptional?: string;
  profileLinkOptional?: string;
  academicGpaOptional?: string;
} | null | undefined) {
  return {
    position: asTrimmed(intake?.position) || null,
    filmUrl: asTrimmed(intake?.filmLinkOptional) || null,
    profileUrl: asTrimmed(intake?.profileLinkOptional) || null,
    gpa: asTrimmed(intake?.academicGpaOptional) || null,
  };
}

export function boardTargetToEngineInput(target: {
  id: string;
  organizationName: string;
  organizationId?: string;
  opportunityLevel?: string;
  bestContactUrl?: string;
  verificationStatus?: string;
  recheckAfter?: string;
  reviewFlags?: string[];
}): {
  boardTarget: {
    targetId: string;
    organizationName: string;
    organizationId: string | null;
    opportunityLevel: string | null;
    sourceUrl: string | null;
    sourceVerification: string | null;
    lastVerifiedDate: string | null;
    stale: boolean;
  };
  program: FitMapProgramInput;
} {
  const url = asTrimmed(target.bestContactUrl);
  const safeUrl = url && isSafeHttpUrl(url) ? url : null;
  return {
    boardTarget: {
      targetId: target.id,
      organizationName: target.organizationName,
      organizationId: target.organizationId ?? null,
      opportunityLevel: asTrimmed(target.opportunityLevel) || null,
      sourceUrl: safeUrl,
      sourceVerification: asTrimmed(target.verificationStatus) || null,
      lastVerifiedDate: asTrimmed(target.recheckAfter) || null,
      stale: Array.isArray(target.reviewFlags) && target.reviewFlags.includes("stale"),
    },
    program: {
      organizationId: target.organizationId ?? null,
      sport: "football",
      division: asTrimmed(target.opportunityLevel) || null,
      officialAthleticsUrl: safeUrl,
      verificationStatus: asTrimmed(target.verificationStatus) || "unverified",
      lastVerifiedAt: asTrimmed(target.recheckAfter) || null,
    },
  };
}

export function snapshotHasAggregateScore(snapshot: FitMapEvaluationSnapshot): boolean {
  const blob = JSON.stringify(snapshot);
  return /fit_score|aggregate|letter.?grade|"grade":\s*"[ABCDF]"|scoutingGrade/i.test(blob);
}

export type { FitMapStaffInput, FitMapSystemEvidenceInput };

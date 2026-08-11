/**
 * Deterministic Recruit Fit Intelligence — evidence-backed fit analysis
 * before outreach generation. Never invents school or athlete facts.
 */

import type { AthleteMessageContext, TargetMessageContext } from "./types";

export const FIT_TIERS = [
  "strong_evidence_fit",
  "promising_fit",
  "possible_fit_research_first",
  "not_currently_supported",
] as const;

export type FitTier = (typeof FIT_TIERS)[number];

export const FIT_TIER_LABELS: Record<FitTier, string> = {
  strong_evidence_fit: "STRONG EVIDENCE FIT",
  promising_fit: "PROMISING FIT",
  possible_fit_research_first: "POSSIBLE FIT — RESEARCH FIRST",
  not_currently_supported: "NOT CURRENTLY SUPPORTED",
};

export const SOFT_FIT_DIMENSIONS = [
  "competitive_level",
  "position",
  "athletic_profile",
  "academic",
  "geographic",
  "system_style",
  "player_development",
  "opportunity_path",
  "evidence_completeness",
  "outreach_readiness",
] as const;

export type SoftFitDimension = (typeof SOFT_FIT_DIMENSIONS)[number];

export type EvidenceFreshness = "current" | "recheck_recommended" | "stale" | "unknown";

export type HardConstraintStatus = "pass" | "fail" | "unknown";

export interface FitEvidenceItem {
  id: string;
  label: string;
  value: string;
  source: string;
  verificationDate: string | null;
  freshness: EvidenceFreshness;
  confidence: "high" | "medium" | "low";
  mayAppearInOutreach: boolean;
}

export interface FitReason {
  explanation: string;
  athleteFactIds: string[];
  programFactIds: string[];
  sourceUrlOrInternal: string;
  verificationDate: string | null;
  confidence: "high" | "medium" | "low";
  mayAppearInOutreach: boolean;
}

export interface SoftFitScore {
  dimension: SoftFitDimension;
  score: number;
  status: "supported" | "partial" | "unsupported" | "unknown";
  explanation: string;
}

export interface RecruitFitBrief {
  overallFitScore: number;
  fitConfidence: "high" | "medium" | "low";
  hardConstraintStatus: HardConstraintStatus;
  hardConstraintFailures: string[];
  fitTier: FitTier;
  fitTierLabel: string;
  topFitReasons: FitReason[];
  whySchoolMayFit: FitReason[];
  whyAthleteMayFit: FitReason[];
  athleteEvidence: FitEvidenceItem[];
  programEvidence: FitEvidenceItem[];
  evidenceGaps: string[];
  fitRisks: string[];
  claimsAllowedInMessage: string[];
  claimsNotAllowed: string[];
  recruiterQuestionsToAnswer: string[];
  athleteActionsBeforeOutreach: string[];
  recommendedOutreachAngle: string;
  recommendedCallToAction: string;
  sourceReferences: string[];
  dataFreshness: EvidenceFreshness;
  humanReviewRequired: boolean;
  softFitDimensions: SoftFitScore[];
  insufficientEvidenceMessage: string | null;
}

function normalizeLevel(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase().replace(/[_\s-]+/g, " ");
}

function levelsCompatible(desired: string | null, program: string | null): HardConstraintStatus {
  const d = normalizeLevel(desired);
  const p = normalizeLevel(program);
  if (!d || !p || p.includes("unknown")) return "unknown";

  const tokens = (s: string) =>
    s
      .replace(/division/g, "d")
      .replace(/ncaa/g, "")
      .split(" ")
      .filter(Boolean);

  const dTokens = new Set(tokens(d));
  const pTokens = tokens(p);

  // Exact desired competitive level match signals
  const levelKeys = ["d1", "d2", "d3", "fbs", "fcs", "naia", "juco", "cccaa", "community"];
  const desiredLevelKey = levelKeys.find((k) => d.includes(k) || dTokens.has(k));
  const programLevelKey = levelKeys.find((k) => p.includes(k) || pTokens.includes(k));

  if (desiredLevelKey && programLevelKey) {
    if (desiredLevelKey === programLevelKey) return "pass";
    // CCCAA / juco / community clustering
    const junior = new Set(["juco", "cccaa", "community"]);
    if (junior.has(desiredLevelKey) && junior.has(programLevelKey)) return "pass";
    return "fail";
  }

  // Substring overlap for descriptive levels
  if (d.includes(p) || p.includes(d)) return "pass";
  for (const t of dTokens) {
    if (t.length >= 3 && p.includes(t)) return "pass";
  }
  return "unknown";
}

function freshnessFromTarget(target: TargetMessageContext): EvidenceFreshness {
  const label = (target.contactReadinessStatus ?? "").toLowerCase();
  if (label.includes("stale") || label.includes("recheck")) return "recheck_recommended";
  if (target.destinationUrl || target.verifiedFitExplanation) return "current";
  return "unknown";
}

function pushEvidence(
  list: FitEvidenceItem[],
  item: Omit<FitEvidenceItem, "freshness"> & { freshness?: EvidenceFreshness },
) {
  list.push({
    freshness: item.freshness ?? "current",
    ...item,
  });
}

/**
 * Build a deterministic Recruit Fit Brief from verified athlete + program context only.
 */
export function buildRecruitFitBrief(input: {
  athlete: AthleteMessageContext;
  target: TargetMessageContext;
  nowIso?: string;
}): RecruitFitBrief {
  const { athlete, target } = input;
  const now = input.nowIso ?? new Date().toISOString().slice(0, 10);
  const athleteEvidence: FitEvidenceItem[] = [];
  const programEvidence: FitEvidenceItem[] = [];
  const whySchoolMayFit: FitReason[] = [];
  const whyAthleteMayFit: FitReason[] = [];
  const evidenceGaps: string[] = [];
  const fitRisks: string[] = [];
  const claimsAllowed: string[] = [];
  const claimsNotAllowed: string[] = [
    "Program needs this position",
    "Scheme fits the athlete",
    "Coach prefers this athlete type",
    "Roster has an opening",
    "Coach is interested",
    "Athlete will contribute immediately",
    "Guaranteed offer, scholarship, or playing time",
  ];
  const hardFailures: string[] = [];

  const addAthlete = (
    id: string,
    label: string,
    value: string | null | undefined,
    mayAppear = true,
  ) => {
    if (!value?.trim()) return;
    pushEvidence(athleteEvidence, {
      id,
      label,
      value: value.trim(),
      source: "athlete_intake",
      verificationDate: now,
      confidence: "high",
      mayAppearInOutreach: mayAppear,
      freshness: "current",
    });
  };

  addAthlete("display_name", "Name", athlete.displayName);
  addAthlete("position", "Position", athlete.position);
  addAthlete("graduation_year", "Graduation year", athlete.graduationYear);
  addAthlete("current_level", "Current level", athlete.currentLevel);
  addAthlete("desired_level", "Desired competitive level", athlete.desiredLevel);
  addAthlete("gpa", "GPA / academic band", athlete.gpaOrBand);
  addAthlete("state", "State / region", athlete.state);
  addAthlete("film_url", "Film", athlete.filmUrl);
  addAthlete("profile_url", "Profile", athlete.profileUrl);
  addAthlete("athlete_notes", "Athlete notes", athlete.athleteNotes, false);
  for (const m of athlete.verifiedMeasurables ?? []) {
    addAthlete(`measurable_${m}`, "Measurable", m);
  }
  for (const a of athlete.verifiedAccomplishments ?? []) {
    addAthlete(`accomplishment_${a}`, "Accomplishment", a);
  }
  for (const s of athlete.selectedStrengths ?? []) {
    addAthlete(`strength_${s}`, "Strength", s);
  }
  if (athlete.schemePreferences) {
    addAthlete("scheme_preferences", "Scheme preference", athlete.schemePreferences, false);
  }

  const freshness = freshnessFromTarget(target);

  const addProgram = (
    id: string,
    label: string,
    value: string | null | undefined,
    source: string,
    mayAppear = true,
  ) => {
    if (!value?.trim()) return;
    pushEvidence(programEvidence, {
      id,
      label,
      value: value.trim(),
      source,
      verificationDate: now,
      confidence: freshness === "current" ? "high" : "medium",
      mayAppearInOutreach: mayAppear && freshness !== "stale",
      freshness,
    });
  };

  addProgram("school_name", "School", target.schoolName, "program_registry");
  addProgram("level", "Competitive level", target.readableLevel, "program_registry");
  addProgram("conference", "Conference", target.conference, "program_registry");
  addProgram("location", "Location", target.location, "program_registry");
  addProgram(
    "fit",
    "Verified fit explanation",
    target.verifiedFitExplanation,
    "engine_fit_explanation",
  );
  addProgram(
    "destination_url",
    "Official destination",
    target.destinationUrl,
    "contact_path",
    false,
  );
  addProgram(
    "official_football_url",
    "Official football URL",
    target.officialFootballUrl,
    "contact_path",
    false,
  );
  addProgram(
    "official_questionnaire",
    "Official questionnaire",
    target.officialQuestionnaire,
    "contact_path",
    false,
  );
  addProgram(
    "official_staff_directory",
    "Staff directory",
    target.officialStaffDirectory,
    "contact_path",
    false,
  );
  addProgram(
    "geographic_fit",
    "Geographic fit note",
    target.geographicFit,
    "engine_geo",
  );

  // Hard constraints
  let hardStatus: HardConstraintStatus = "pass";
  const levelStatus = levelsCompatible(athlete.desiredLevel, target.readableLevel);
  if (levelStatus === "fail") {
    hardStatus = "fail";
    hardFailures.push(
      `Desired competitive level (${athlete.desiredLevel}) does not match verified program level (${target.readableLevel}).`,
    );
  } else if (levelStatus === "unknown" && athlete.desiredLevel && target.readableLevel) {
    // keep pass but note unknown
    evidenceGaps.push(
      "We do not yet have enough verified information to fully confirm competitive-level compatibility.",
    );
  }

  if (!target.schoolName?.trim()) {
    hardStatus = "fail";
    hardFailures.push("School identity is missing.");
  }

  if (!target.actionable && target.destinationType === "none") {
    fitRisks.push("No verified actionable contact path yet — research the official destination first.");
  }

  // Soft dimensions
  const soft: SoftFitScore[] = [];

  const levelSoft: SoftFitScore = {
    dimension: "competitive_level",
    score: levelStatus === "pass" ? 90 : levelStatus === "fail" ? 10 : 40,
    status:
      levelStatus === "pass"
        ? "supported"
        : levelStatus === "fail"
          ? "unsupported"
          : "unknown",
    explanation:
      levelStatus === "pass"
        ? `Athlete requested ${athlete.desiredLevel} and the program is verified ${target.readableLevel}.`
        : levelStatus === "fail"
          ? hardFailures[0] ?? "Competitive levels conflict."
          : "Competitive-level compatibility is not fully verified.",
  };
  soft.push(levelSoft);

  if (levelStatus === "pass" && athlete.desiredLevel && target.readableLevel) {
    whySchoolMayFit.push({
      explanation: levelSoft.explanation,
      athleteFactIds: ["desired_level"],
      programFactIds: ["level"],
      sourceUrlOrInternal: "program_registry:level",
      verificationDate: now,
      confidence: "high",
      mayAppearInOutreach: true,
    });
    whyAthleteMayFit.push({
      explanation: `You are targeting ${athlete.desiredLevel}, which matches this program’s verified level.`,
      athleteFactIds: ["desired_level"],
      programFactIds: ["level"],
      sourceUrlOrInternal: "athlete_intake:desired_level",
      verificationDate: now,
      confidence: "high",
      mayAppearInOutreach: true,
    });
    claimsAllowed.push(
      `Mention that you are seeking ${athlete.desiredLevel} and this program is verified at that level.`,
    );
  }

  soft.push({
    dimension: "position",
    score: athlete.position ? 70 : 20,
    status: athlete.position ? "partial" : "unknown",
    explanation: athlete.position
      ? `Athlete position (${athlete.position}) is recorded; program roster need is unknown and must not be claimed.`
      : "Position is missing.",
  });
  if (!athlete.position) evidenceGaps.push("Add your position.");

  soft.push({
    dimension: "athletic_profile",
    score: athlete.filmUrl || athlete.profileUrl ? 75 : 25,
    status: athlete.filmUrl || athlete.profileUrl ? "partial" : "unknown",
    explanation:
      athlete.filmUrl || athlete.profileUrl
        ? "Verified film/profile link is available for recruiter evaluation."
        : "No verified film or profile link yet.",
  });
  if (!athlete.filmUrl && !athlete.profileUrl) {
    evidenceGaps.push("Add a verified film or profile link.");
  } else if (athlete.filmUrl) {
    whyAthleteMayFit.push({
      explanation: "Verified film is available so a recruiter can evaluate you quickly.",
      athleteFactIds: ["film_url"],
      programFactIds: [],
      sourceUrlOrInternal: athlete.filmUrl,
      verificationDate: now,
      confidence: "high",
      mayAppearInOutreach: true,
    });
    claimsAllowed.push("Include your verified film link.");
  }

  soft.push({
    dimension: "academic",
    score: athlete.gpaOrBand ? 70 : 30,
    status: athlete.gpaOrBand ? "partial" : "unknown",
    explanation: athlete.gpaOrBand
      ? `Verified academic information (${athlete.gpaOrBand}) can be shared; program admissions minima are not confirmed here.`
      : "Academic context is missing.",
  });
  if (athlete.gpaOrBand) {
    claimsAllowed.push(`Share verified academic information: ${athlete.gpaOrBand}.`);
  } else {
    evidenceGaps.push("Add GPA or academic band when available.");
  }

  const geoSupported = Boolean(
    (athlete.state && target.geographicFit) ||
      (athlete.state && target.location?.toLowerCase().includes(athlete.state.toLowerCase())),
  );
  soft.push({
    dimension: "geographic",
    score: geoSupported ? 80 : athlete.state || target.location ? 45 : 25,
    status: geoSupported ? "supported" : athlete.state || target.location ? "partial" : "unknown",
    explanation: geoSupported
      ? `Geography aligns: athlete preference/state (${athlete.state}) with program location/geo note.`
      : "Geographic fit is not fully verified from current evidence.",
  });
  if (geoSupported && athlete.state) {
    whySchoolMayFit.push({
      explanation: `Your geography preference includes ${athlete.state}, and this program’s verified location/geo note supports that preference.`,
      athleteFactIds: ["state"],
      programFactIds: target.geographicFit ? ["geographic_fit"] : ["location"],
      sourceUrlOrInternal: "engine_geo",
      verificationDate: now,
      confidence: "medium",
      mayAppearInOutreach: true,
    });
  }

  soft.push({
    dimension: "system_style",
    score: athlete.schemePreferences ? 40 : 20,
    status: "unknown",
    explanation:
      "Scheme/system fit requires official program evidence. Do not claim scheme alignment without it.",
  });
  if (athlete.schemePreferences) {
    evidenceGaps.push(
      "We do not yet have enough verified information to claim this type of fit (scheme/system).",
    );
    claimsNotAllowed.push("Claim that the program scheme matches your preference without official evidence");
  }

  soft.push({
    dimension: "player_development",
    score: 20,
    status: "unknown",
    explanation:
      "Player-development pathway claims require official program-development evidence.",
  });

  soft.push({
    dimension: "opportunity_path",
    score: target.actionable ? 70 : 35,
    status: target.actionable ? "partial" : "unknown",
    explanation: target.actionable
      ? `Verified contact path available (${target.contactReadinessStatus}). Contact readiness is not competitive fit.`
      : "Official opportunity path still needs verification.",
  });

  const evidenceCount = athleteEvidence.length + programEvidence.length;
  soft.push({
    dimension: "evidence_completeness",
    score: Math.min(95, 20 + evidenceCount * 8),
    status: evidenceCount >= 8 ? "supported" : evidenceCount >= 4 ? "partial" : "unknown",
    explanation: `${evidenceCount} verified evidence items available.`,
  });

  soft.push({
    dimension: "outreach_readiness",
    score: target.actionable && athlete.position && athlete.graduationYear ? 80 : 40,
    status:
      target.actionable && athlete.position && athlete.graduationYear
        ? "partial"
        : "unknown",
    explanation:
      "Outreach readiness reflects missing identity/path facts — not popularity or roster need.",
  });

  if (target.verifiedFitExplanation) {
    whySchoolMayFit.push({
      explanation: target.verifiedFitExplanation,
      athleteFactIds: athlete.factIds.filter((id) =>
        ["desired_level", "position", "state", "current_level"].includes(id),
      ),
      programFactIds: ["fit"],
      sourceUrlOrInternal: "engine_fit_explanation",
      verificationDate: now,
      confidence: freshness === "stale" ? "low" : "medium",
      mayAppearInOutreach: freshness !== "stale" && freshness !== "unknown",
    });
  } else {
    evidenceGaps.push(
      "We do not yet have enough verified information to claim this type of fit (school-specific engine explanation).",
    );
  }

  if (!athlete.graduationYear) evidenceGaps.push("Add your graduation year.");
  if (!athlete.displayName) evidenceGaps.push("Add your preferred display name.");

  const supportedSoft = soft.filter((s) => s.status === "supported").length;
  const softAvg =
    soft.reduce((sum, s) => sum + s.score, 0) / Math.max(1, soft.length);

  let overall =
    hardStatus === "fail" ? Math.min(softAvg, 25) : Math.round(softAvg * 0.85 + supportedSoft * 3);
  overall = Math.max(0, Math.min(100, overall));

  let fitTier: FitTier;
  if (hardStatus === "fail") {
    fitTier = "not_currently_supported";
  } else if (supportedSoft >= 2 && overall >= 70 && whySchoolMayFit.length >= 2) {
    fitTier = "strong_evidence_fit";
  } else if (overall >= 50 && (whySchoolMayFit.length >= 1 || whyAthleteMayFit.length >= 1)) {
    fitTier = "promising_fit";
  } else {
    fitTier = "possible_fit_research_first";
  }

  // Stale/unknown evidence cannot support strong factual claims
  if (freshness === "stale" || freshness === "unknown") {
    if (fitTier === "strong_evidence_fit") fitTier = "promising_fit";
    fitRisks.push("Some program evidence is stale or unknown — avoid strong factual fit claims.");
  }

  const topFitReasons = [...whySchoolMayFit, ...whyAthleteMayFit]
    .filter((r) => r.mayAppearInOutreach)
    .slice(0, 4);

  const insufficient =
    topFitReasons.length === 0
      ? "We do not yet have enough verified information to claim this type of fit."
      : null;

  const fitConfidence: RecruitFitBrief["fitConfidence"] =
    fitTier === "strong_evidence_fit"
      ? "high"
      : fitTier === "promising_fit"
        ? "medium"
        : "low";

  const recruiterQuestions = [
    "Who is the athlete (name, grad year, position)?",
    "Where can staff evaluate film or profile?",
    "Why this specific program, based on verified facts?",
    "What respectful next step is requested?",
  ];

  const athleteActions = [
    ...evidenceGaps.slice(0, 4),
    "Review claimsAllowedInMessage before writing.",
    "Do not claim roster need, coach interest, or scheme fit without official evidence.",
  ];

  const angle =
    fitTier === "not_currently_supported"
      ? "Do not portray this school as a fit until hard constraints are resolved."
      : topFitReasons[0]?.explanation ??
        "Introduce yourself honestly and ask for guidance on the official next step.";

  const cta = target.officialQuestionnaire
    ? "Should I complete another recruiting form for your program?"
    : "Would you be willing to evaluate my film?";

  const sourceReferences = [
    ...programEvidence.map((e) => `${e.source}:${e.id}`),
    ...athleteEvidence.map((e) => `${e.source}:${e.id}`),
  ];

  return {
    overallFitScore: overall,
    fitConfidence,
    hardConstraintStatus: hardStatus,
    hardConstraintFailures: hardFailures,
    fitTier,
    fitTierLabel: FIT_TIER_LABELS[fitTier],
    topFitReasons,
    whySchoolMayFit: whySchoolMayFit.slice(0, 4),
    whyAthleteMayFit: whyAthleteMayFit.slice(0, 4),
    athleteEvidence,
    programEvidence,
    evidenceGaps,
    fitRisks,
    claimsAllowedInMessage: claimsAllowed,
    claimsNotAllowed,
    recruiterQuestionsToAnswer: recruiterQuestions,
    athleteActionsBeforeOutreach: athleteActions,
    recommendedOutreachAngle: angle,
    recommendedCallToAction: cta,
    sourceReferences,
    dataFreshness: freshness,
    humanReviewRequired: true,
    softFitDimensions: soft,
    insufficientEvidenceMessage: insufficient,
  };
}

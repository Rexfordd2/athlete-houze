/**
 * Message quality rubric + recruiter 10-second scan (deterministic).
 * Does not predict recruitment probability.
 */

import type { AthleteMessageContext, TargetMessageContext } from "./types";
import { countWords } from "./safety";
import type { ClaimLedger } from "./claim-ledger";
import type { RecruitFitBrief } from "./fit-intelligence";

export interface QualityDimensionScore {
  id: string;
  label: string;
  score: number;
  guidance: string;
}

export interface MessageQualityRubric {
  overall: number;
  dimensions: QualityDimensionScore[];
  improvements: string[];
  massTemplateWarning: boolean;
}

export interface RecruiterQuickView {
  athleteName: string | null;
  graduationYear: string | null;
  position: string | null;
  location: string | null;
  academicSummary: string | null;
  athleticProof: string | null;
  filmLink: string | null;
  profileLink: string | null;
  whyThisProgram: string | null;
  requestedNextStep: string | null;
  missingItems: string[];
  tenSecondReady: boolean;
  scanNotes: string[];
}

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function hasSchoolSpecificFit(body: string, schoolName: string, fit?: string | null): boolean {
  const lower = body.toLowerCase();
  if (!schoolName) return false;
  const named = lower.includes(schoolName.toLowerCase());
  if (!named) return false;
  if (fit && fit.length > 20) {
    const tokens = fit
      .toLowerCase()
      .split(/\W+/)
      .filter((t) => t.length > 4)
      .slice(0, 6);
    return tokens.some((t) => lower.includes(t)) || /because|fits|program|level/i.test(body);
  }
  return /because|fits|program|interested in your/i.test(body);
}

export function scoreMessageQuality(input: {
  subject: string;
  body: string;
  athlete: AthleteMessageContext;
  target: TargetMessageContext;
  fit?: RecruitFitBrief | null;
  ledger?: ClaimLedger | null;
}): MessageQualityRubric {
  const text = `${input.subject}\n${input.body}`;
  const words = countWords(text);
  const dims: QualityDimensionScore[] = [];
  const improvements: string[] = [];

  const factual =
    (input.ledger?.blockedSentences.length ?? 0) > 0
      ? 20
      : (input.ledger?.unsupportedSentences.length ?? 0) > 0
        ? 45
        : 85;
  dims.push({
    id: "factual_accuracy",
    label: "Factual accuracy",
    score: factual,
    guidance:
      factual < 70
        ? "This sentence makes a claim that is not supported by your profile."
        : "Facts map to verified or athlete-supplied evidence.",
  });
  if (factual < 70) improvements.push(dims[dims.length - 1]!.guidance);

  const schoolSpecific = hasSchoolSpecificFit(
    input.body,
    input.target.schoolName,
    input.target.verifiedFitExplanation,
  )
    ? 85
    : 35;
  dims.push({
    id: "school_specificity",
    label: "School specificity",
    score: schoolSpecific,
    guidance:
      schoolSpecific < 60
        ? "Your message is clear, but it does not yet explain why this school fits."
        : "Includes a school-specific reason.",
  });
  if (schoolSpecific < 60) {
    improvements.push(
      "This sounds like a mass message because the program-specific reason is missing.",
    );
  }

  const authenticity = /i am|i'm|my name|thank you/i.test(input.body) ? 75 : 55;
  dims.push({
    id: "athlete_authenticity",
    label: "Athlete authenticity",
    score: authenticity,
    guidance: "This should still sound like you.",
  });

  const fitEvidence =
    input.fit?.topFitReasons.length && schoolSpecific >= 60
      ? 80
      : input.fit?.insufficientEvidenceMessage
        ? 40
        : 50;
  dims.push({
    id: "fit_evidence",
    label: "Fit evidence",
    score: fitEvidence,
    guidance:
      fitEvidence < 60
        ? "Add one verified reason this program matches you."
        : "Fit evidence is present.",
  });

  const scan =
    Boolean(input.athlete.graduationYear && text.includes(input.athlete.graduationYear)) &&
    Boolean(input.athlete.position && text.toLowerCase().includes(input.athlete.position.toLowerCase()))
      ? 80
      : 45;
  dims.push({
    id: "recruiter_scanability",
    label: "Recruiter scanability",
    score: scan,
    guidance:
      scan < 60
        ? "Your strongest verified proof appears too late in the message."
        : "Core identity is easy to find.",
  });
  if (scan < 60) improvements.push(dims[dims.length - 1]!.guidance);

  const brevity = words >= 80 && words <= 220 ? 90 : words < 50 ? 40 : words > 280 ? 45 : 70;
  dims.push({
    id: "brevity",
    label: "Brevity",
    score: brevity,
    guidance: `About ${words} words (target ~120–200 for first email).`,
  });

  dims.push({
    id: "professionalism",
    label: "Professionalism",
    score: /!\s*!| ASAP|urgent offer/i.test(text) ? 40 : 85,
    guidance: "Keep respectful, low-pressure tone.",
  });

  const cta = /\?|evaluate my film|next step|questionnaire|recruiting form/i.test(input.body)
    ? 85
    : 40;
  dims.push({
    id: "clear_cta",
    label: "Clear call to action",
    score: cta,
    guidance: cta < 60 ? "Add a clear, low-pressure request." : "Call to action is clear.",
  });
  if (cta < 60) improvements.push(dims[dims.length - 1]!.guidance);

  const links =
    (input.athlete.filmUrl && text.includes(input.athlete.filmUrl)) ||
    (input.athlete.profileUrl && text.includes(input.athlete.profileUrl))
      ? 90
      : input.athlete.filmUrl || input.athlete.profileUrl
        ? 40
        : 30;
  dims.push({
    id: "link_completeness",
    label: "Link completeness",
    score: links,
    guidance: links < 60 ? "Your film link is missing." : "Verified links included.",
  });
  if (links < 60 && (input.athlete.filmUrl || input.athlete.profileUrl)) {
    improvements.push("Your film link is missing.");
  }

  const safety = (input.ledger?.blockedSentences.length ?? 0) > 0 ? 15 : 90;
  dims.push({
    id: "safety",
    label: "Safety",
    score: safety,
    guidance: safety < 50 ? "Remove guarantee or invented-interest language." : "No blocked safety claims detected.",
  });

  const overall = clamp(
    dims.reduce((sum, d) => sum + d.score, 0) / Math.max(1, dims.length),
  );

  return {
    overall,
    dimensions: dims,
    improvements: [...new Set(improvements)],
    massTemplateWarning: schoolSpecific < 60,
  };
}

export function buildRecruiterQuickView(input: {
  subject: string;
  body: string;
  athlete: AthleteMessageContext;
  target: TargetMessageContext;
  fit?: RecruitFitBrief | null;
}): RecruiterQuickView {
  const text = `${input.subject}\n${input.body}`;
  const missing: string[] = [];
  const notes: string[] = [];

  const nameVisible =
    input.athlete.displayName && text.includes(input.athlete.displayName)
      ? input.athlete.displayName
      : null;
  if (!nameVisible) missing.push("Athlete name not clearly visible");

  const yearVisible =
    input.athlete.graduationYear && text.includes(input.athlete.graduationYear)
      ? input.athlete.graduationYear
      : null;
  if (!yearVisible) missing.push("Graduation year not visible");

  const positionVisible =
    input.athlete.position &&
    text.toLowerCase().includes(input.athlete.position.toLowerCase())
      ? input.athlete.position
      : null;
  if (!positionVisible) missing.push("Position not visible");

  const filmVisible =
    input.athlete.filmUrl && text.includes(input.athlete.filmUrl)
      ? input.athlete.filmUrl
      : null;
  if (input.athlete.filmUrl && !filmVisible) missing.push("Film link not in message");

  const profileVisible =
    input.athlete.profileUrl && text.includes(input.athlete.profileUrl)
      ? input.athlete.profileUrl
      : null;

  const academic =
    input.athlete.gpaOrBand && text.includes(input.athlete.gpaOrBand)
      ? input.athlete.gpaOrBand
      : input.athlete.gpaOrBand
        ? null
        : null;
  if (input.athlete.gpaOrBand && !academic) missing.push("Academic context not in message");

  const why =
    input.fit?.topFitReasons[0]?.explanation ??
    (hasSchoolSpecificFit(input.body, input.target.schoolName, input.target.verifiedFitExplanation)
      ? "School-specific interest stated"
      : null);
  if (!why) missing.push("School-specific reason unclear");

  const nextStepMatch = input.body.match(/[^.?!]*(?:\?|evaluate my film|next step|questionnaire)[^.?!]*[.?!]?/i);
  const nextStep = nextStepMatch?.[0]?.trim() ?? null;
  if (!nextStep) missing.push("Requested next step unclear");

  const athleticProof =
    filmVisible || profileVisible || academic || positionVisible || null;

  const concise = countWords(text) <= 240;
  if (!concise) notes.push("Message may be longer than a quick phone read.");

  const tenSecondReady =
    Boolean(nameVisible && yearVisible && positionVisible && why && nextStep) &&
    missing.length <= 2;

  notes.push(
    tenSecondReady
      ? "Recruiter can identify the athlete in about 10 seconds."
      : "Essential identity or request may take longer than 10 seconds to find.",
  );
  if (!filmVisible && !profileVisible) {
    notes.push("No film/profile link visible for evaluation.");
  }

  return {
    athleteName: nameVisible,
    graduationYear: yearVisible,
    position: positionVisible,
    location: input.athlete.state,
    academicSummary: academic ?? input.athlete.gpaOrBand,
    athleticProof,
    filmLink: filmVisible,
    profileLink: profileVisible,
    whyThisProgram: why,
    requestedNextStep: nextStep,
    missingItems: missing,
    tenSecondReady,
    scanNotes: notes,
  };
}

/** Deterministic recruiter-readability evaluation checklist. */
export function evaluateRecruiterReadability(view: RecruiterQuickView): {
  canIdentifyIn10Seconds: boolean;
  graduationYearVisible: boolean;
  positionVisible: boolean;
  filmVisible: boolean;
  academicVisible: boolean;
  schoolSpecificClear: boolean;
  concise: boolean;
  nextStepClear: boolean;
  unsupportedClaimsFlag: boolean;
  appearsMassGenerated: boolean;
} {
  return {
    canIdentifyIn10Seconds: view.tenSecondReady,
    graduationYearVisible: Boolean(view.graduationYear),
    positionVisible: Boolean(view.position),
    filmVisible: Boolean(view.filmLink),
    academicVisible: Boolean(view.academicSummary),
    schoolSpecificClear: Boolean(view.whyThisProgram),
    concise: !view.scanNotes.some((n) => n.includes("longer")),
    nextStepClear: Boolean(view.requestedNextStep),
    unsupportedClaimsFlag: view.missingItems.some((m) =>
      m.toLowerCase().includes("unsupported"),
    ),
    appearsMassGenerated: !view.whyThisProgram,
  };
}

/**
 * Session NILRoster Portfolio Preview — pure derivation from the shared
 * SessionAthleteSnapshot. Not a saved profile. Not a publishing surface.
 *
 * Never writes to storage, URLs, analytics, logs, or private APIs.
 */

import type { PublicPreviewResult } from "@/lib/recruiting-board/public-preview-match";
import type {
  SessionAthleteSnapshot,
  SessionAutopilotAction,
  SessionAuthorizedIntake,
  SessionEvidenceItem,
  StatusColor,
} from "./types";
import {
  gradeLabel,
  scoutingGradeFromFitScore,
  statusColorFromGrade,
  statusColorLabel,
} from "./scouting";
import { resolveEvidenceIds } from "./evidence";

export const PORTFOLIO_PRODUCT_LABEL = "NILRoster Portfolio Preview";

export const PORTFOLIO_SESSION_ONLY_LABEL = "Private session preview";

export const PORTFOLIO_NOTICES = {
  notSaved: "Not saved",
  notPublished: "Not published",
  clearsOnRefresh:
    "Clears when this browser session ends or refreshes",
  sessionOnly:
    "This portfolio preview exists only in this browser session.",
  notVisible:
    "It is not saved, published, or visible to recruiters, coaches, sponsors, or the public.",
  notGuarantee:
    "It is not a scholarship prediction, recruiting evaluation, or statement of third-party interest.",
  nilrosterNotConnected:
    "NILRoster is not connected. This preview organizes session evidence only — it does not create a saved NILRoster profile.",
} as const;

export const PORTFOLIO_STORY_PROMPTS = [
  "What do you want coaches to understand about your game?",
  "What separates your approach or preparation?",
  "What evidence supports that statement?",
  "What are you still developing?",
  "What values should your athletic identity communicate?",
] as const;

export type PortfolioSourceLabel =
  | "Athlete entered"
  | "Public catalog"
  | "Athlete Houze derived"
  | "Demo"
  | "Information needed"
  | "Not connected";

export type PortfolioReadinessCategoryId =
  | "recruiting_identity"
  | "athletic_proof"
  | "academic_proof"
  | "development_proof"
  | "brand_clarity"
  | "contact_readiness"
  | "sharing_readiness";

export type PortfolioReadinessStatus =
  | "ready"
  | "partial"
  | "information_needed"
  | "not_connected"
  | "unavailable";

export type PortfolioClaim = {
  label: string;
  value: string;
  sourceLabel: PortfolioSourceLabel;
  evidenceIds: string[];
};

export type PortfolioProofCategory = {
  id: string;
  label: string;
  status: "Information needed" | "Not connected" | "Unavailable in this beta";
  reason: string;
  evidenceIds: string[];
};

export type PortfolioReadinessCategory = {
  id: PortfolioReadinessCategoryId;
  label: string;
  status: PortfolioReadinessStatus;
  /** A–F or traffic light only when semantics genuinely apply. */
  grade: string | null;
  statusColor: StatusColor | null;
  reason: string;
  supportingEvidenceIds: string[];
  missingRequirements: string[];
  nextAction: string;
};

export type PortfolioRecruitingSummary = {
  numberScored: number;
  numberDisplayed: number;
  topFitThemes: string[];
  fitReasons: string[];
  cautions: string[];
  missingInformation: string[];
  currentFilters: string[];
  manualNextAction: string;
  mode: PublicPreviewResult["mode"] | "none";
  boardHref: "/recruiting-board";
};

export type PortfolioParentExplanation = {
  whatCreatedPreview: string[];
  fromAthlete: string[];
  derived: string[];
  notVerified: string[];
  missing: string[];
  whatWouldHelp: string[];
  notBeingSaved: string[];
  whoCanSee: string[];
  notGuaranteed: string[];
  notices: string[];
};

export type PortfolioPreviewView = {
  productLabel: typeof PORTFOLIO_PRODUCT_LABEL;
  sessionOnlyLabel: typeof PORTFOLIO_SESSION_ONLY_LABEL;
  notices: string[];
  header: {
    sessionAthleteLabel: string;
    position: string;
    graduationYear: string;
    currentCompetitionLevel: string;
    footballType: string;
    targetLevels: string;
    targetRegions: string;
    portfolioReadinessStatus: string;
    sessionOnlyNotice: string;
  };
  athleticSnapshot: PortfolioClaim[];
  recruitingSummary: PortfolioRecruitingSummary;
  performanceProof: PortfolioProofCategory[];
  storyPrompts: readonly string[];
  readinessPlan: PortfolioReadinessCategory[];
  nextActions: SessionAutopilotAction[];
  parentExplanation: PortfolioParentExplanation;
  snapshotId: string;
  calculatedAt: string | null;
  hasSessionAthlete: boolean;
};

export function sourceLabelForEvidence(
  item: SessionEvidenceItem,
): PortfolioSourceLabel {
  switch (item.sourceType) {
    case "session_intake":
      return "Athlete entered";
    case "public_catalog":
      return "Public catalog";
    case "derived":
      return "Athlete Houze derived";
    case "synthetic_demo":
      return "Demo";
    case "unconnected":
      return "Not connected";
    case "missing":
    default:
      return "Information needed";
  }
}

function claimFromEvidence(
  evidence: SessionAthleteSnapshot["evidence"],
  evidenceId: string,
  labelOverride?: string,
): PortfolioClaim | null {
  const [item] = resolveEvidenceIds(evidence, [evidenceId]);
  if (!item) return null;
  return {
    label: labelOverride ?? item.label,
    value: item.value,
    sourceLabel: sourceLabelForEvidence(item),
    evidenceIds: [item.evidenceId],
  };
}

function headerFromIntake(intake: SessionAuthorizedIntake | null): PortfolioPreviewView["header"] {
  if (!intake) {
    return {
      sessionAthleteLabel: "Session Athlete",
      position: "Information needed",
      graduationYear: "Information needed",
      currentCompetitionLevel: "Information needed",
      footballType: "Information needed",
      targetLevels: "Information needed",
      targetRegions: "Information needed",
      portfolioReadinessStatus: "Information needed — complete session intake",
      sessionOnlyNotice: PORTFOLIO_NOTICES.sessionOnly,
    };
  }
  return {
    sessionAthleteLabel: "Session Athlete",
    position: intake.position,
    graduationYear: intake.gradYear,
    currentCompetitionLevel: intake.currentLevel,
    footballType: intake.footballType,
    targetLevels: intake.desiredLevels.join(", "),
    targetRegions: intake.statesRegions.join(", "),
    portfolioReadinessStatus: "Session preview ready — proof incomplete",
    sessionOnlyNotice: PORTFOLIO_NOTICES.sessionOnly,
  };
}

function buildRecruitingSummary(
  snapshot: SessionAthleteSnapshot,
): PortfolioRecruitingSummary {
  const matching = snapshot.matching;
  const intake = snapshot.intake;

  if (!matching || !intake) {
    return {
      numberScored: 0,
      numberDisplayed: 0,
      topFitThemes: ["Information needed"],
      fitReasons: ["Information needed — complete recruiting intake to score public fits."],
      cautions: ["Information needed"],
      missingInformation: [
        "Authorized session intake",
        "Public matching result",
      ],
      currentFilters: ["Information needed"],
      manualNextAction: "Complete the progressive recruiting intake",
      mode: "none",
      boardHref: "/recruiting-board",
    };
  }

  if (matching.mode === "empty") {
    return {
      numberScored: matching.totalMatches,
      numberDisplayed: matching.targets.length,
      topFitThemes: ["No displayed public fits for current filters"],
      fitReasons: [
        matching.emptyStateMessage ??
          "Current filters did not produce public program matches.",
      ],
      cautions: matching.unsupportedLevels.map(
        (level) => `Unsupported level in this beta catalog: ${level}`,
      ),
      missingInformation: [
        "Programs surviving current hard filters",
        ...matching.diagnostics.hardFiltersApplied.map(
          (f) => `Filter applied: ${f}`,
        ),
      ],
      currentFilters: [
        `Position: ${intake.position}`,
        `Levels: ${intake.desiredLevels.join(", ")}`,
        `Regions: ${intake.statesRegions.join(", ")}`,
        `Football type: ${intake.footballType}`,
      ],
      manualNextAction:
        matching.emptyRecoveryAction ??
        "Revise competition levels or geographic filters on the Recruiting Board",
      mode: "empty",
      boardHref: "/recruiting-board",
    };
  }

  const top = matching.targets.slice(0, 5);
  const tierCounts = new Map<string, number>();
  for (const t of matching.targets) {
    tierCounts.set(t.fitTierLabel, (tierCounts.get(t.fitTierLabel) ?? 0) + 1);
  }
  const topFitThemes = [...tierCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([label, count]) => `${label} (${count})`);

  const fitReasons = top.map((t) => {
    const grade = scoutingGradeFromFitScore(t.fitScore);
    const color = statusColorFromGrade(grade);
    return `${t.organizationName}: ${t.whyItMayFit} (${gradeLabel(grade)} · ${statusColorLabel(color)} — Athlete Houze derived, not verified coach interest)`;
  });

  const cautions = top
    .map((t) => t.caution)
    .filter((c): c is string => Boolean(c));

  const missingInformation = [
    ...new Set(top.map((t) => t.stillUnknown)),
    "Verified athletic measurements: Information needed",
    "Game film: Information needed",
  ];

  return {
    numberScored: matching.totalMatches,
    numberDisplayed: matching.targets.length,
    topFitThemes: topFitThemes.length ? topFitThemes : ["Information needed"],
    fitReasons,
    cautions: cautions.length ? cautions : ["No caution notes on top displayed fits"],
    missingInformation,
    currentFilters: [
      `Position: ${intake.position}`,
      `Graduation year: ${intake.gradYear}`,
      `Levels: ${intake.desiredLevels.join(", ")}`,
      `Regions: ${intake.statesRegions.join(", ")}`,
      `Football type: ${intake.footballType}`,
      ...matching.diagnostics.hardFiltersApplied.map((f) => `Hard filter: ${f}`),
    ],
    manualNextAction:
      top[0]?.nextAction ??
      "Review top school-fit explanations on the Recruiting Board",
    mode: "preview",
    boardHref: "/recruiting-board",
  };
}

function buildPerformanceProof(
  snapshot: SessionAthleteSnapshot,
): PortfolioProofCategory[] {
  const evidence = snapshot.evidence;
  return [
    {
      id: "verified_measurements",
      label: "Verified measurements",
      status: "Information needed",
      reason: "Session intake does not collect verified athletic measurements.",
      evidenceIds: ["session:evidence:performance-proof"],
    },
    {
      id: "game_film",
      label: "Game film",
      status: "Unavailable in this beta",
      reason: "Film upload and linking are disabled in this session preview.",
      evidenceIds: ["session:evidence:performance-proof"],
    },
    {
      id: "competition_history",
      label: "Competition history",
      status: "Information needed",
      reason: "Competition history is not collected in progressive recruiting intake.",
      evidenceIds: ["session:evidence:performance-proof"],
    },
    {
      id: "performance_development",
      label: "Performance development",
      status: "Not connected",
      reason: "Vanta performance systems are not connected to this session.",
      evidenceIds: ["integration:vanta", "session:evidence:performance-proof"],
    },
    {
      id: "availability_recovery",
      label: "Availability / recovery",
      status: "Unavailable in this beta",
      reason: "Recovery and availability tracking are not connected in this beta.",
      evidenceIds: ["session:evidence:performance-proof"],
    },
    {
      id: "academic_information",
      label: "Academic information",
      status: "Information needed",
      reason:
        evidence.items.find((i) => i.evidenceId === "session:evidence:academic-eligibility")
          ?.value ?? "Information needed",
      evidenceIds: ["session:evidence:academic-eligibility"],
    },
    {
      id: "coach_references",
      label: "Coach references",
      status: "Unavailable in this beta",
      reason: "Coach reference collection and sharing are disabled.",
      evidenceIds: ["session:evidence:brand-portfolio"],
    },
  ];
}

function category(
  partial: Omit<PortfolioReadinessCategory, "grade" | "statusColor"> & {
    grade?: string | null;
    statusColor?: StatusColor | null;
  },
): PortfolioReadinessCategory {
  return {
    grade: partial.grade ?? null,
    statusColor: partial.statusColor ?? null,
    ...partial,
  };
}

function buildReadinessPlan(
  snapshot: SessionAthleteSnapshot,
): PortfolioReadinessCategory[] {
  const hasIntake = snapshot.intakeCompletionStatus === "complete";
  const matching = snapshot.matching;
  const top = matching?.mode === "preview" ? matching.targets[0] : null;
  const topGrade = top ? scoutingGradeFromFitScore(top.fitScore) : null;
  const topColor = topGrade ? statusColorFromGrade(topGrade) : null;

  return [
    category({
      id: "recruiting_identity",
      label: "Recruiting identity",
      status: hasIntake ? "ready" : "information_needed",
      grade: topGrade,
      statusColor: topColor,
      reason: hasIntake
        ? "Authorized session recruiting facts are present. Fit grade reflects public catalog matching — not a talent ranking."
        : "Missing information — not athletic failure. Complete session intake to establish recruiting identity.",
      supportingEvidenceIds: hasIntake
        ? [
            "session:intake:position",
            "session:intake:grad-year",
            "session:intake:levels",
            "session:intake:region",
          ]
        : ["session:intake:missing"],
      missingRequirements: hasIntake
        ? []
        : ["Position", "Graduation year", "Levels", "Regions", "Football type"],
      nextAction: hasIntake
        ? "Review recruiting identity on the Recruiting Board"
        : "Complete the progressive recruiting intake",
    }),
    category({
      id: "athletic_proof",
      label: "Athletic proof",
      status: "information_needed",
      reason:
        "Missing information — verified performance proof is not present. This is not graded as athletic failure.",
      supportingEvidenceIds: ["session:evidence:performance-proof"],
      missingRequirements: [
        "Verified measurements",
        "Game film",
        "Competition history",
      ],
      nextAction: "Collect one current verified performance result outside Athlete Houze",
    }),
    category({
      id: "academic_proof",
      label: "Academic proof",
      status: "information_needed",
      reason:
        "Missing information — academic eligibility is not collected in this session.",
      supportingEvidenceIds: ["session:evidence:academic-eligibility"],
      missingRequirements: ["Academic eligibility confirmation"],
      nextAction: "Verify academic eligibility information with the family outside this session",
    }),
    category({
      id: "development_proof",
      label: "Development proof",
      status: "not_connected",
      reason: "Vanta development systems remain Not connected in this beta.",
      supportingEvidenceIds: ["integration:vanta", "session:evidence:performance-proof"],
      missingRequirements: ["Connected development evidence source"],
      nextAction: "Treat Vanta as not connected until an authorized pathway exists",
    }),
    category({
      id: "brand_clarity",
      label: "Brand clarity",
      status: "information_needed",
      reason:
        "Brand / portfolio assets are Information needed. NILRoster is Not connected — this preview does not create a saved profile.",
      supportingEvidenceIds: [
        "session:evidence:brand-portfolio",
        "integration:nilroster",
      ],
      missingRequirements: [
        "Brand / portfolio assets",
        "Connected NILRoster profile (blocked in this phase)",
      ],
      nextAction: "Use the story prompts below as offline drafting guidance — answers are not saved here",
    }),
    category({
      id: "contact_readiness",
      label: "Contact readiness",
      status: matching?.mode === "preview" ? "partial" : "information_needed",
      reason:
        matching?.mode === "preview"
          ? "Public contact paths appear on Board cards for manual athlete action. Automated outreach remains disabled."
          : "Missing information — public matches are required before contact readiness can be assessed.",
      supportingEvidenceIds:
        matching?.mode === "preview"
          ? ["derived:recruiting:summary"]
          : matching?.mode === "empty"
            ? ["derived:recruiting:empty"]
            : ["session:intake:missing"],
      missingRequirements: [
        "Human-reviewed outreach draft (manual)",
        "Parent or coach approval before any outreach",
      ],
      nextAction:
        matching?.mode === "preview"
          ? "Prepare a coach outreach draft for manual review — Athlete Houze will not send it"
          : "Complete intake and review Recruiting Board matches first",
    }),
    category({
      id: "sharing_readiness",
      label: "Sharing readiness",
      status: "unavailable",
      reason:
        "Public, recruiter, coach, and sponsor sharing remain disabled. Private profile saving is unavailable.",
      supportingEvidenceIds: ["integration:nilroster", "session:evidence:brand-portfolio"],
      missingRequirements: [
        "Approved legal documents",
        "Guardian verification provider",
        "Authorized private saving pathway",
      ],
      nextAction: "Keep this preview private in the browser session — do not attempt to publish",
    }),
  ];
}

function buildParentExplanation(
  snapshot: SessionAthleteSnapshot,
): PortfolioParentExplanation {
  const pv = snapshot.parentView;
  return {
    whatCreatedPreview: [
      "Authorized session recruiting intake fields (when present).",
      "Deterministic public college catalog matching.",
      "Session evidence registry labels (entered, catalog, derived, demo, missing, not connected).",
      PORTFOLIO_NOTICES.nilrosterNotConnected,
    ],
    fromAthlete: pv.whatAthleteEntered,
    derived: [
      ...pv.derivedConclusions,
      "Derived recruiting conclusions are Athlete Houze calculations — not verified coach or school statements.",
    ],
    notVerified: [
      "No athletic measurements, film, academics, or coach references are verified in this preview.",
      "Demo readiness illustrations are labeled Demo and are not athlete proof.",
      "NILRoster, Vanta, GameSpeed, and NIL Base are Not connected.",
    ],
    missing: pv.informationStillMissing,
    whatWouldHelp: [
      "One verified performance result documented outside this session.",
      "Academic eligibility confirmation with the family.",
      "Clear athletic story answers drafted offline using the prompts shown.",
      "Review of top public school-fit explanations on the Recruiting Board.",
    ],
    notBeingSaved: [
      PORTFOLIO_NOTICES.sessionOnly,
      ...pv.whatIsNotBeingSaved,
      "No NILRoster profile, share link, or public URL is created.",
    ],
    whoCanSee: [
      "Only people using this browser tab can see this preview.",
      PORTFOLIO_NOTICES.notVisible,
    ],
    notGuaranteed: [
      PORTFOLIO_NOTICES.notGuarantee,
      ...pv.whatIsNotGuaranteed,
    ],
    notices: [
      PORTFOLIO_NOTICES.sessionOnly,
      PORTFOLIO_NOTICES.notVisible,
      PORTFOLIO_NOTICES.notGuarantee,
    ],
  };
}

/**
 * Build the NILRoster Portfolio Preview from the shared session snapshot.
 * Deterministic for a fixed snapshot identity and calculation time.
 */
export function buildPortfolioPreview(
  snapshot: SessionAthleteSnapshot,
): PortfolioPreviewView {
  const hasSessionAthlete = snapshot.intakeCompletionStatus === "complete";
  const athleticSnapshot: PortfolioClaim[] = [];

  for (const id of [
    "session:intake:position",
    "session:intake:grad-year",
    "session:intake:stage",
    "session:intake:levels",
    "session:intake:region",
    "session:intake:football-type",
    "derived:recruiting:summary",
    "derived:recruiting:empty",
    "session:evidence:performance-proof",
    "session:evidence:academic-eligibility",
    "session:evidence:brand-portfolio",
    "integration:vanta",
    "integration:nilroster",
    "demo:readiness:session-completeness",
    "session:intake:missing",
  ]) {
    const claim = claimFromEvidence(snapshot.evidence, id);
    if (claim) athleticSnapshot.push(claim);
  }

  // Surface a few public-catalog program claims without duplicating all 25 cards.
  if (snapshot.matching?.mode === "preview") {
    for (const target of snapshot.matching.targets.slice(0, 3)) {
      const catalog = claimFromEvidence(
        snapshot.evidence,
        `catalog:program:${target.id}`,
      );
      const derived = claimFromEvidence(
        snapshot.evidence,
        `derived:recruiting:match:${target.id}`,
        `Public fit · ${target.organizationName}`,
      );
      if (catalog) athleticSnapshot.push(catalog);
      if (derived) athleticSnapshot.push(derived);
    }
  }

  const readinessPlan = buildReadinessPlan(snapshot);
  const header = headerFromIntake(snapshot.intake);
  if (hasSessionAthlete) {
    const needed = readinessPlan.filter(
      (c) =>
        c.status === "information_needed" ||
        c.status === "not_connected" ||
        c.status === "unavailable",
    ).length;
    header.portfolioReadinessStatus = `Session preview ready · ${needed} proof categories still incomplete or unavailable`;
  }

  return {
    productLabel: PORTFOLIO_PRODUCT_LABEL,
    sessionOnlyLabel: PORTFOLIO_SESSION_ONLY_LABEL,
    notices: [
      PORTFOLIO_SESSION_ONLY_LABEL,
      PORTFOLIO_NOTICES.notSaved,
      PORTFOLIO_NOTICES.notPublished,
      PORTFOLIO_NOTICES.clearsOnRefresh,
      PORTFOLIO_NOTICES.nilrosterNotConnected,
    ],
    header,
    athleticSnapshot,
    recruitingSummary: buildRecruitingSummary(snapshot),
    performanceProof: buildPerformanceProof(snapshot),
    storyPrompts: PORTFOLIO_STORY_PROMPTS,
    readinessPlan,
    nextActions: snapshot.autopilot.actions,
    parentExplanation: buildParentExplanation(snapshot),
    snapshotId: snapshot.snapshotId,
    calculatedAt: snapshot.lastCalculationTime,
    hasSessionAthlete,
  };
}

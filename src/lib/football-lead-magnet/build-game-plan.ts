import { deriveAgeBand, isYouthAthlete } from "@/lib/progressive-profile/age-band";
import {
  buildWhyMayFit,
  formatTargetLevel,
  formatTargetRegion,
  isDoNotUseTarget,
} from "@/lib/recruiting-board/target-board";
import type { RecruitingTarget } from "@/lib/recruiting-board/types";
import {
  isSafeHttpUrl,
  normalizePublicSourceUrl,
} from "@/lib/recruiting-board/safety-gates";
import type {
  BuildFootballGamePlanInput,
  FootballContactReadiness,
  FootballGamePlanResult,
  FootballImmediateAction,
  FootballProofSignal,
  FootballPublicSchoolCard,
  FootballRecruitingStageDiagnosis,
  FootballResultMode,
} from "./types";
import {
  FOOTBALL_PUBLIC_PREVIEW_LIMIT,
  FOOTBALL_PUBLIC_TARGET_SCAN_LIMIT,
} from "./types";

const SAVE_UNLOCKS = [
  "Full searchable football-program directory alongside your Best 25",
  "Source verification workflow for each school",
  "Draft-only outreach messages you control — never auto-sent",
  "Weekly next-action plan and progressive profile asks",
  "Resume on this device without rebuilding from scratch",
] as const;

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .map((item) => asString(item))
        .filter(Boolean),
    ),
  );
}

function asNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const n = Number.parseInt(value, 10);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function asReviewFlags(
  value: unknown,
): Array<"fallback_only" | "stale" | "needs_manual_review"> {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (flag): flag is "fallback_only" | "stale" | "needs_manual_review" =>
      flag === "fallback_only" ||
      flag === "stale" ||
      flag === "needs_manual_review",
  );
}

/** Map a raw target-like record into a RecruitingTarget when safe; else null. */
export function coerceSafeRecruitingTarget(
  raw: Record<string, unknown>,
): RecruitingTarget | null {
  const organizationName = asString(raw.organizationName);
  const organizationId = asString(raw.organizationId) || organizationName;
  const bestContactUrl = normalizePublicSourceUrl(asString(raw.bestContactUrl));
  const targetRank = asNumber(raw.targetRank);
  const id = asString(raw.id) || `${organizationId}-${targetRank || 0}`;

  if (!organizationName) return null;

  const target: RecruitingTarget = {
    id,
    athleteId: asString(raw.athleteId),
    organizationId,
    organizationName,
    opportunityLevel: asString(raw.opportunityLevel),
    bestContactPathType: asString(raw.bestContactPathType),
    bestContactUrl,
    verificationStatus: asString(raw.verificationStatus),
    contactPriority: asString(raw.contactPriority),
    recheckAfter: asString(raw.recheckAfter),
    nextAction: asString(raw.nextAction),
    warnings: asString(raw.warnings),
    missingProof: asString(raw.missingProof),
    targetTier: asString(raw.targetTier),
    targetRank: targetRank || 999,
    pathwayType: asString(raw.pathwayType),
    isFallback: Boolean(raw.isFallback),
    whyThisTarget: asString(raw.whyThisTarget),
    expansionTier: asString(raw.expansionTier),
    fitReason: asString(raw.fitReason),
    whyRecommended: asString(raw.whyRecommended),
    riskWarning: asString(raw.riskWarning),
    reviewFlags: asReviewFlags(raw.reviewFlags),
  };

  if (isDoNotUseTarget(target)) return null;
  return target;
}

export function diagnoseRecruitingStage(
  intake: BuildFootballGamePlanInput["intake"],
  safeTargetCount: number,
): FootballRecruitingStageDiagnosis {
  const urgency = asString(intake?.urgency).toLowerCase();
  const film = asString(intake?.filmLinkOptional);
  const profile = asString(intake?.profileLinkOptional);
  const hasProof = Boolean(film || profile);

  if (urgency === "high" && safeTargetCount === 0) {
    return {
      stageId: "urgent_build",
      label: "Urgent — build proof and a board first",
      summary:
        "You flagged high urgency, but we do not yet have a safe school preview. Focus on public film/profile links and honest fit filters before outreach.",
    };
  }

  if (safeTargetCount > 0 && hasProof) {
    return {
      stageId: "outreach_careful",
      label: "Shortlist forming — contact carefully",
      summary:
        "You have public proof signals and at least one real engine target. Verify each source page before any individual outreach.",
    };
  }

  if (safeTargetCount > 0 && !hasProof) {
    return {
      stageId: "shortlist_ready",
      label: "Targets available — proof still thin",
      summary:
        "The public-source matcher produced your Best 25 from the current program universe. Adding public film or a public profile will improve readiness before you contact anyone.",
    };
  }

  if (!hasProof) {
    return {
      stageId: "building_proof",
      label: "Building proof",
      summary:
        "Start with public film or a public athlete profile. Coaches usually need something they can open before investing time.",
    };
  }

  return {
    stageId: "exploring",
    label: "Exploring fit",
    summary:
      "You have some direction, but a durable school board still needs engine coverage or clearer filters. Save to continue building without mass outreach.",
  };
}

function buildProofSignals(
  intake: BuildFootballGamePlanInput["intake"],
  missingProof: BuildFootballGamePlanInput["missingProof"],
): { strongest: FootballProofSignal | null; gaps: FootballProofSignal[] } {
  const film = asString(intake?.filmLinkOptional);
  const profile = asString(intake?.profileLinkOptional);
  const gpa = asString(intake?.academicGpaOptional);

  const candidates: FootballProofSignal[] = [
    {
      id: "film",
      label: "Public film link",
      present: Boolean(film) && isSafeHttpUrl(film),
      note: film
        ? "You provided a public film link."
        : "Add a Hudl, YouTube, or team film link you are comfortable sharing.",
    },
    {
      id: "profile",
      label: "Public athlete profile",
      present: Boolean(profile) && isSafeHttpUrl(profile),
      note: profile
        ? "You provided a public profile link."
        : "Add MaxPreps, SportsRecruits, NCSA, or a team bio link.",
    },
    {
      id: "gpa_band",
      label: "GPA band (optional)",
      present: Boolean(gpa),
      note: gpa
        ? "Optional academic context is on file for fit conversations."
        : "Optional — only share a band you are comfortable documenting.",
    },
  ];

  const strongest =
    candidates.find((c) => c.present) ??
    null;

  const gapsFromEngine: FootballProofSignal[] = [];
  for (const item of missingProof ?? []) {
    const proofItem = asString(item?.proofItem);
    if (!proofItem) continue;
    gapsFromEngine.push({
      id: `engine-${proofItem.toLowerCase().replace(/\s+/g, "-").slice(0, 40)}`,
      label: proofItem,
      present: false,
      note: asString(item?.notes) || "Engine flagged this as missing recruiting proof.",
    });
  }

  const fieldGaps = candidates.filter((c) => !c.present);
  const seen = new Set<string>();
  const gaps: FootballProofSignal[] = [];
  for (const gap of [...gapsFromEngine, ...fieldGaps]) {
    const key = gap.label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    gaps.push(gap);
  }

  return { strongest, gaps: gaps.slice(0, 5) };
}

function sourceQualityLabel(target: RecruitingTarget, verifiedAt: string | null): string {
  if (target.reviewFlags.includes("needs_manual_review")) return "Needs manual review";
  if (target.reviewFlags.includes("stale")) return "May be outdated — re-check";
  if (target.isFallback || target.reviewFlags.includes("fallback_only")) {
    return "Fallback / general path";
  }
  if (verifiedAt) return "Source confirmed in session";
  if (
    target.verificationStatus === "verified" ||
    target.verificationStatus === "verified_current"
  ) {
    return "Public registry verified";
  }
  return "Unverified public source";
}

function publicVerificationLabel(
  target: RecruitingTarget,
  verifiedAt: string | null,
): string {
  if (target.reviewFlags.includes("needs_manual_review")) return "Needs manual review";
  if (target.reviewFlags.includes("stale") || target.verificationStatus === "needs_recheck") {
    return "Needs recheck";
  }
  if (verifiedAt) return "Confirmed by athlete or family";
  if (
    target.verificationStatus === "verified" ||
    target.verificationStatus === "verified_current"
  ) {
    return "Public registry verified";
  }
  return "Not yet verified";
}

function schoolCardReadiness(target: RecruitingTarget): FootballContactReadiness {
  if (
    target.isFallback ||
    target.reviewFlags.includes("fallback_only") ||
    target.reviewFlags.includes("stale") ||
    target.reviewFlags.includes("needs_manual_review") ||
    target.missingProof.trim()
  ) {
    return "Contact Carefully";
  }
  if (
    target.contactPriority === "primary" ||
    target.expansionTier === "nearby_fit" ||
    target.verificationStatus === "verified"
  ) {
    return "Ready to Contact";
  }
  return "Contact Carefully";
}

export function toPublicSchoolCard(
  target: RecruitingTarget,
  verifiedAt: string | null,
): FootballPublicSchoolCard {
  const warnings: string[] = [];
  if (target.warnings.trim()) warnings.push(target.warnings.trim());
  if (target.riskWarning.trim()) warnings.push(target.riskWarning.trim());
  if (target.isFallback || target.reviewFlags.includes("fallback_only")) {
    warnings.push("Fallback path only — confirm it fits your goals.");
  }
  if (target.reviewFlags.includes("stale")) {
    warnings.push("Source may be outdated — re-check before outreach.");
  }
  if (target.reviewFlags.includes("needs_manual_review")) {
    warnings.push("Needs manual review before contact.");
  }

  return {
    targetId: target.id,
    organization: target.organizationName,
    level: formatTargetLevel(target.opportunityLevel),
    location: formatTargetRegion(target),
    whyItMayFit: buildWhyMayFit(target),
    fitTier: target.targetTier.trim() || target.expansionTier.trim() || "Engine ranked fit",
    sourceQuality: sourceQualityLabel(target, verifiedAt),
    contactPathType: target.bestContactPathType.trim() || "Public institutional path",
    verification: publicVerificationLabel(target, verifiedAt),
    lastVerified: verifiedAt || target.recheckAfter || "Not verified yet",
    readiness: schoolCardReadiness(target),
    missingProof: target.missingProof.trim() || "None listed",
    nextAction: target.nextAction.trim() || "Open the official source after you save your board.",
    warnings,
  };
}

export function computeOverallReadiness(input: {
  safeTargetCount: number;
  hasStrongProof: boolean;
  hasCarefulTargets: boolean;
  status: BuildFootballGamePlanInput["status"];
}): { readiness: FootballContactReadiness; explanation: string } {
  if (input.status === "failed" || input.safeTargetCount === 0) {
    return {
      readiness: "Build First",
      explanation:
        "There is not enough safe, real engine target data yet for outreach. Build proof and a board before contacting schools.",
    };
  }

  if (input.hasStrongProof && !input.hasCarefulTargets) {
    return {
      readiness: "Ready to Contact",
      explanation:
        "You have public proof and cleaner engine targets. Still verify each official page yourself — Athlete Houze never sends messages for you.",
    };
  }

  return {
    readiness: "Contact Carefully",
    explanation:
      "Targets exist, but proof gaps, stale sources, or fallback paths mean you should verify carefully and personalize any individual outreach.",
  };
}

export function buildImmediateActions(input: {
  readiness: FootballContactReadiness;
  gaps: FootballProofSignal[];
  safeTargetCount: number;
  youthPath: boolean;
  privateSavingEnabled?: boolean;
}): FootballImmediateAction[] {
  const actions: FootballImmediateAction[] = [];

  if (input.safeTargetCount === 0) {
    actions.push({
      id: "clarify_fit_filters",
      title: "Tighten your fit filters",
      detail:
        "Confirm position, grad year, levels, and states so the engine can search real coverage — we will not invent schools.",
      effort: "5 minutes",
    });
  } else {
    actions.push({
      id: "review_preview",
      title: "Review your personalized Best 25",
      detail:
        "Review why each program may fit, then open the full directory to inspect every program matching your selected states and levels.",
      effort: "5 minutes",
    });
  }

  const topGap = input.gaps[0];
  if (topGap) {
    actions.push({
      id: `fix-${topGap.id}`,
      title: `Close proof gap: ${topGap.label}`,
      detail: topGap.note,
      effort: "5 minutes",
    });
  } else {
    actions.push({
      id: "verify_one_source",
      title: "Prepare to verify one official source",
      detail:
        "After you save, open one school’s official page and confirm it is current before any outreach draft.",
      effort: "2 minutes",
    });
  }

  if (input.youthPath) {
    actions.push({
      id: "guardian_path",
      title: "Involve a parent/guardian before saving",
      detail:
        "For high-school athletes, acknowledge a guardian path so family can review the board — we do not collect parent phone numbers here.",
      effort: "2 minutes",
    });
  } else if (input.readiness === "Build First") {
    actions.push({
      id: "add_public_film",
      title: "Add public film or profile",
      detail:
        "Public proof is the fastest way to move from Build First toward careful contact readiness.",
      effort: "15 minutes",
    });
  } else if (input.privateSavingEnabled === false) {
    actions.push({
      id: "request_manual_onboarding",
      title: "Request manual beta onboarding",
      detail:
        "Saving is unavailable in this beta, so copy what you want to keep and ask an operator to onboard you by hand.",
      effort: "2 minutes",
    });
  } else {
    actions.push({
      id: "save_board",
      title: "Save your board to unlock the full plan",
      detail:
        "Saving preserves this session on your device, unlocks verification and draft tools, and never auto-emails coaches.",
      effort: "2 minutes",
    });
  }

  return actions.slice(0, 3);
}

function improvementHints(input: {
  readiness: FootballContactReadiness;
  gaps: FootballProofSignal[];
  safeTargetCount: number;
  pathwayNote: string;
  privateSavingEnabled: boolean;
  accountLinked: boolean;
}): string[] {
  const hints: string[] = [];
  if (input.safeTargetCount === 0) {
    hints.push(
      "Real school previews appear only when the football contact engine has coverage for your filters — we never invent schools.",
    );
  }
  for (const gap of input.gaps.slice(0, 2)) {
    hints.push(`Improving “${gap.label}” would strengthen readiness.`);
  }
  if (input.readiness !== "Ready to Contact") {
    hints.push(
      "Verified official sources and fewer fallback paths move you toward Ready to Contact.",
    );
  }
  if (input.pathwayNote) {
    hints.push(input.pathwayNote);
  }
  hints.push(
    input.accountLinked
      ? "This public board is saved to your account and available in Recruiting FitMap. Private Passport, family notes, and Autopilot remain locked until legal setup is complete."
      : input.privateSavingEnabled
        ? "Saving unlocks the full board, weekly next actions, and progressive profile asks — still draft-only, still human-controlled."
        : "Account-linked saving is unavailable in this beta, so copy anything you want to keep and request manual onboarding for a human-run board.",
  );
  return hints.slice(0, 5);
}

/**
 * Build the anonymous-safe game plan. Never invents schools.
 * Does not include contact URLs, emails, phones, drafts, or bulk lists.
 */
export function buildFootballGamePlan(
  input: BuildFootballGamePlanInput,
): FootballGamePlanResult {
  const intake = input.intake ?? null;
  const privateSavingEnabled = input.privateSavingEnabled !== false;
  const ageBand = deriveAgeBand(
    asString(intake?.currentLevel) || "high_school",
    asString(intake?.gradYear) || "",
    input.now ?? new Date(),
  );
  const youthPath = isYouthAthlete(
    ageBand,
    asString(intake?.currentLevel) || "high_school",
  );

  const verificationByTarget = new Map<string, string>();
  for (const v of input.verifications ?? []) {
    if (v?.targetId) {
      verificationByTarget.set(v.targetId, asString(v.verifiedAt) || "Verified");
    }
  }

  const safeTargets: RecruitingTarget[] = [];
  // Bound CPU: public conversion never scans beyond Best 25 / scan limit.
  const boundedRawTargets = (input.targets ?? []).slice(
    0,
    FOOTBALL_PUBLIC_TARGET_SCAN_LIMIT,
  );
  for (const raw of boundedRawTargets) {
    if (!raw || typeof raw !== "object") continue;
    const coerced = coerceSafeRecruitingTarget(raw as Record<string, unknown>);
    if (coerced) safeTargets.push(coerced);
  }

  // Preserve engine rank order; never fabricate extras.
  safeTargets.sort((a, b) => a.targetRank - b.targetRank);

  let mode: FootballResultMode = "preview";
  if (input.status === "pending" || input.status === "running") {
    mode = "building";
  } else if (input.status === "failed") {
    mode = "engine_failed";
  } else if (safeTargets.length === 0) {
    mode = "empty";
  }

  const inspectableCards = safeTargets.map((t) =>
    toPublicSchoolCard(t, verificationByTarget.get(t.id) ?? null),
  );
  const previewTargets = inspectableCards.slice(0, FOOTBALL_PUBLIC_PREVIEW_LIMIT);
  const cards = previewTargets;

  const { strongest, gaps } = buildProofSignals(intake, input.missingProof);
  const hasCarefulTargets = cards.some(
    (c) => c.readiness === "Contact Carefully" || c.warnings.length > 0,
  );
  const { readiness, explanation } = computeOverallReadiness({
    safeTargetCount: safeTargets.length,
    hasStrongProof: Boolean(strongest?.present),
    hasCarefulTargets: hasCarefulTargets || !strongest?.present,
    status: input.status,
  });

  // If we have clean verified non-fallback cards + proof, upgrade.
  const allPreviewClean =
    cards.length > 0 &&
    cards.every((c) => c.readiness === "Ready to Contact" && c.warnings.length === 0);
  const finalReadiness =
    readiness === "Contact Carefully" &&
    allPreviewClean &&
    Boolean(strongest?.present)
      ? "Ready to Contact"
      : readiness;
  const finalExplanation =
    finalReadiness === "Ready to Contact" && readiness !== "Ready to Contact"
      ? "Your preview schools look comparatively clean and you have public proof. Still verify each official page — we never auto-send."
      : explanation;

  const recruitingStage = diagnoseRecruitingStage(intake, safeTargets.length);
  const immediateActions = buildImmediateActions({
    readiness: finalReadiness,
    gaps,
    safeTargetCount: safeTargets.length,
    youthPath,
    privateSavingEnabled,
  });

  const emptyStateMessage =
    mode === "empty"
      ? "No safe school matches are available from the public-source matcher for these filters yet. We will not invent schools. Save your board to keep working, refine filters, or try again when coverage expands."
      : mode === "engine_failed"
        ? "The recruiting board could not finish this build. Your intake is preserved in this session — try again later or save to resume on the Recruiting Board."
        : null;

  return {
    sessionId: input.sessionId,
    status: input.status,
    stage: input.stage,
    mode,
    recruitingStage,
    readiness: mode === "building" ? "Build First" : finalReadiness,
    readinessExplanation:
      mode === "building"
        ? "Your game plan is still building from the public-source matcher. Results appear when the build completes — we will not show fictional schools while waiting."
        : finalExplanation,
    improvementHints: improvementHints({
      readiness: finalReadiness,
      gaps,
      safeTargetCount: safeTargets.length,
      pathwayNote: asString(input.pathwaySummary?.summary),
      privateSavingEnabled,
      accountLinked: input.accountLinked === true,
    }),
    strongestProof: strongest,
    proofGaps: gaps,
    immediateActions,
    targetPreview: mode === "preview" ? cards : [],
    inspectableTargets: mode === "preview" ? inspectableCards : [],
    previewLimit: FOOTBALL_PUBLIC_PREVIEW_LIMIT,
    totalSafeTargetsKnown: safeTargets.length,
    emptyStateMessage,
    engineError: mode === "engine_failed" ? asString(input.publicError) || "Engine build failed." : null,
    youthPath,
    saveUnlocks: privateSavingEnabled ? [...SAVE_UNLOCKS] : [],
    directoryPreferences: {
      states: asStringList(intake?.statesRegions).map((state) => state.toUpperCase()),
      desiredLevels: asStringList(intake?.desiredLevels),
      footballType: asString(intake?.footballType) || null,
    },
    accountLinked: input.accountLinked === true,
  };
}

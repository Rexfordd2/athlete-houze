/**
 * Deterministic primary recruiting next-action.
 * Exactly one action from session state — no AI, no workflow framework.
 */

import type { ClientBuildFailure } from "./build-failure";
import { buildCollegeFitShortlist } from "./college-fit-shortlist";
import { countTop5VerificationProgress } from "./next-recruiting-action";
import { buildProofChecklist } from "./proof-checklist";
import { assessProofLinkReadiness } from "./proof-readiness";
import { recruitingBoardSupportsSport } from "./sport-support";
import { isDoNotUseTarget } from "./target-board";
import type {
  AthleteFacingWeeklyPackage,
  ClientRecruitingPackage,
  RecruitingIntakeInput,
  RecruitingJobStatus,
  TargetStatusMap,
  TargetStatusProgress,
  UrlVerification,
} from "./types";

export type NextActionEffort = "2 minutes" | "5 minutes" | "15 minutes";

export type RecruitingPrimaryActionKey =
  | "invalid_session"
  | "sport_not_supported"
  | "incomplete_profile"
  | "board_not_built"
  | "board_empty"
  | "build_running"
  | "build_failed"
  | "no_safe_targets"
  | "sources_need_verification"
  | "shortlist_missing"
  | "proof_gap"
  | "drafts_locked"
  | "draft_requires_personalization"
  | "first_outreach_ready"
  | "follow_up_due"
  | "continue_outreach_wave"
  | "review_top_programs";

export interface RecruitingPrimaryAction {
  actionKey: RecruitingPrimaryActionKey;
  title: string;
  whyItMatters: string;
  estimatedEffort: NextActionEffort;
  destinationRoute: string;
  ctaLabel: string;
  blocking: boolean;
}

export type ReadyToActItemId =
  | "public_film_link"
  | "public_profile_link"
  | "source_confirmed_current"
  | "contact_path_checked"
  | "message_personalized"
  | "shortlist_understood"
  | "parent_coach_reviewed";

export interface ReadyToActItem {
  id: ReadyToActItemId;
  label: string;
  met: boolean;
}

export const READY_TO_ACT_DISCLAIMER =
  "Meeting these checks means you are ready to act carefully — it does not guarantee replies, offers, scholarships, or recruiting results.";

export interface DecideRecruitingNextActionInput {
  sessionId: string | null | undefined;
  /** True when the client failed to load a requested session. */
  sessionUnavailable?: boolean;
  status?: RecruitingJobStatus | null;
  package?: AthleteFacingWeeklyPackage | null;
  verifications?: UrlVerification[] | null;
  verificationProgress?: {
    total: number;
    verified: number;
    allVerified: boolean;
  } | null;
  targetStatuses?: TargetStatusMap | null;
  targetStatusProgress?: TargetStatusProgress | null;
  /** Optional intake snapshot when available (start/resume/coach paths). */
  intake?: Partial<RecruitingIntakeInput> | null;
  /** Optional personalization completion signal from draft UI. */
  personalizationComplete?: boolean | null;
  /** Optional signal that a parent/coach review note exists. */
  parentOrCoachReviewed?: boolean | null;
  /**
   * Persisted draft count when outreach draft bodies are deferred from the
   * board first-paint package.
   */
  draftCount?: number | null;
  failure?: ClientBuildFailure | null;
  /** The athlete's primary sport. Omitted when the caller does not know it. */
  sport?: string | null;
}

function sessionQuery(sessionId: string): string {
  return `session=${encodeURIComponent(sessionId)}`;
}

function routeFor(
  page: "start" | "board" | "drafts" | "plan",
  sessionId: string | null,
): string {
  if (page === "start") {
    return sessionId
      ? `/dashboard/recruiting-board?${sessionQuery(sessionId)}`
      : "/dashboard/recruiting-board";
  }
  if (!sessionId) return "/dashboard/recruiting-board";
  if (page === "board") {
    return `/dashboard/recruiting-board/board?${sessionQuery(sessionId)}`;
  }
  if (page === "drafts") {
    return `/dashboard/recruiting-board/drafts?${sessionQuery(sessionId)}`;
  }
  return `/dashboard/recruiting-board/plan?${sessionQuery(sessionId)}`;
}

function asTrimmed(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Required public intake fields for a usable athlete recruiting profile. */
export function isAthleteProfileIncomplete(
  intake: Partial<RecruitingIntakeInput> | null | undefined,
): boolean {
  if (!intake || typeof intake !== "object") return true;
  if (!asTrimmed(intake.position)) return true;
  if (!/^\d{4}$/.test(asTrimmed(intake.gradYear))) return true;
  if (!asTrimmed(intake.currentLevel)) return true;
  if (!Array.isArray(intake.desiredLevels) || intake.desiredLevels.length === 0) {
    return true;
  }
  if (!Array.isArray(intake.statesRegions) || intake.statesRegions.length === 0) {
    return true;
  }
  if (!asTrimmed(intake.footballType)) return true;
  if (!asTrimmed(intake.urgency)) return true;
  return false;
}

function emptyProgress(): TargetStatusProgress {
  return {
    total: 0,
    verified: 0,
    draftReady: 0,
    contactedManually: 0,
    followUpNeeded: 0,
    needsReview: 0,
  };
}

function hasSafeBoardTargets(pkg: AthleteFacingWeeklyPackage): boolean {
  const targets = Array.isArray(pkg.best25Targets) ? pkg.best25Targets : [];
  return targets.some((target) => target && !isDoNotUseTarget(target));
}

function action(
  partial: RecruitingPrimaryAction,
): RecruitingPrimaryAction {
  return partial;
}

/**
 * Returns exactly one primary recruiting action using fixed priority order.
 */
export function decideRecruitingNextAction(
  input: DecideRecruitingNextActionInput,
): RecruitingPrimaryAction {
  const sessionId =
    typeof input.sessionId === "string" && input.sessionId.trim()
      ? input.sessionId.trim()
      : null;

  // 0. The board is football-only; other sports get research, not a board ladder.
  if (input.sport !== undefined && !recruitingBoardSupportsSport(input.sport)) {
    return action({
      actionKey: "sport_not_supported",
      title: "Research colleges for your sport",
      whyItMatters:
        "The Recruiting Board builds football boards only. Save colleges for research while support for your sport is built.",
      estimatedEffort: "15 minutes",
      destinationRoute: "/dashboard/recruiting-fitmap/colleges?scope=all",
      ctaLabel: "Browse colleges",
      blocking: false,
    });
  }

  // 1. Invalid or unavailable session
  if (input.sessionUnavailable === true) {
    return action({
      actionKey: "invalid_session",
      title: "Reload your recruiting board",
      whyItMatters:
        "Your board could not be loaded, so board actions are paused until it loads. This does not delete or change any saved work.",
      estimatedEffort: "2 minutes",
      // The resume path reloads an existing board; it does not reset one.
      destinationRoute: routeFor("start", sessionId),
      ctaLabel: "Reload board",
      blocking: true,
    });
  }

  // 2. Incomplete athlete profile
  const completedBoardReady =
    Boolean(sessionId) &&
    input.status === "completed" &&
    Boolean(input.package && Array.isArray(input.package.best25Targets));

  if (!completedBoardReady) {
    if (!sessionId || (input.intake !== undefined && isAthleteProfileIncomplete(input.intake))) {
      // No session → finish profile. Explicit incomplete intake → finish profile.
      // Session without intake snapshot and without a completed board falls through
      // to build/board states unless intake was explicitly incomplete.
      if (!sessionId || isAthleteProfileIncomplete(input.intake ?? null)) {
        return action({
          actionKey: "incomplete_profile",
          title: "Finish your athlete recruiting profile",
          whyItMatters:
            "Position, graduation year, level, regions, and football type are required before we can build a reliable target board.",
          estimatedEffort: "5 minutes",
          destinationRoute: routeFor("start", sessionId),
          ctaLabel: "Finish profile",
          blocking: true,
        });
      }
    }
  }

  if (!sessionId) {
    return action({
      actionKey: "incomplete_profile",
      title: "Finish your athlete recruiting profile",
      whyItMatters:
        "You need a completed public recruiting profile before a Best 25 board can be built.",
      estimatedEffort: "5 minutes",
      destinationRoute: "/dashboard/recruiting-board",
      ctaLabel: "Finish profile",
      blocking: true,
    });
  }

  const status = input.status ?? "pending";

  // 4. Build running (check before generic "not built")
  if (status === "running") {
    return action({
      actionKey: "build_running",
      title: "Wait while your board finishes building",
      whyItMatters:
        "The recruiting package is still generating. Checking progress keeps you from acting on incomplete targets.",
      estimatedEffort: "2 minutes",
      destinationRoute: routeFor("start", sessionId),
      ctaLabel: "Check build progress",
      blocking: true,
    });
  }

  // 5. Build failed
  if (status === "failed") {
    const failure = input.failure;
    if (failure?.nextStep === "adjust_intake") {
      return action({
        actionKey: "build_failed",
        title: "Adjust your level selection",
        whyItMatters: failure.userMessage,
        estimatedEffort: "5 minutes",
        destinationRoute: "/dashboard/recruiting-board?new=1",
        ctaLabel: "Start a new board",
        blocking: true,
      });
    }
    if (failure?.nextStep === "use_public_preview" || failure?.nextStep === "contact_operator") {
      return action({
        actionKey: "build_failed",
        title: "Use the public football preview",
        whyItMatters: failure.userMessage,
        estimatedEffort: "5 minutes",
        destinationRoute: "/football",
        ctaLabel: "Open public preview",
        blocking: true,
      });
    }
    return action({
      actionKey: "build_failed",
      title: failure?.retryable === false ? "This board cannot be retried" : "Retry your board build",
      whyItMatters:
        failure?.userMessage ??
        "The last build did not finish. Retry from setup or ask a coach to review the failure before outreach.",
      estimatedEffort: "5 minutes",
      destinationRoute: routeFor("start", sessionId),
      ctaLabel: failure?.retryable === false ? "Start a new board" : "Retry build",
      blocking: true,
    });
  }

  // 3b. Honest empty board — engine finished with zero valid matches
  if (status === "completed_empty") {
    return action({
      actionKey: "board_empty",
      title: "No matching schools yet",
      whyItMatters:
        "Your board build finished, but no safe matches were found for this profile. Broaden states or levels and rebuild when ready.",
      estimatedEffort: "5 minutes",
      destinationRoute: routeFor("start", sessionId),
      ctaLabel: "Review profile",
      blocking: false,
    });
  }

  // 3. Board not built
  if (status !== "completed" || !input.package) {
    return action({
      actionKey: "board_not_built",
      title: "Start building your Best 25 board",
      whyItMatters:
        "Your recruiting profile is ready, but the weekly target board has not been created yet.",
      estimatedEffort: "2 minutes",
      destinationRoute: routeFor("start", sessionId),
      ctaLabel: "Build board",
      blocking: true,
    });
  }

  const pkg = input.package;

  const verifications = Array.isArray(input.verifications) ? input.verifications : [];
  const verificationProgress = input.verificationProgress ?? {
    total: Array.isArray(pkg.best25Targets) ? pkg.best25Targets.length : 0,
    verified: 0,
    allVerified: false,
  };
  const targetStatusProgress = input.targetStatusProgress ?? emptyProgress();
  const targetStatuses = input.targetStatuses ?? {};

  // 6. No safe targets
  if (!hasSafeBoardTargets(pkg)) {
    return action({
      actionKey: "no_safe_targets",
      title: "Review board safety filters",
      whyItMatters:
        "There are no safe Best 25 targets left to work. Rebuild or clear do-not-use blocks before outreach.",
      estimatedEffort: "15 minutes",
      destinationRoute: routeFor("board", sessionId),
      ctaLabel: "Review board",
      blocking: true,
    });
  }

  const top5 = countTop5VerificationProgress(pkg.best25Targets, verifications);

  // 7. Sources need verification (top verify set incomplete)
  if (top5.total > 0 && top5.verified < top5.total) {
    return action({
      actionKey: "sources_need_verification",
      title:
        top5.verified === 0
          ? "Confirm your first source page"
          : "Keep confirming Top Verify source pages",
      whyItMatters:
        "Source confirmation proves the school page is still current before you trust fit notes or drafts.",
      estimatedEffort: "5 minutes",
      destinationRoute: routeFor("board", sessionId),
      ctaLabel: "Verify sources",
      blocking: true,
    });
  }

  // 8. Shortlist missing
  const shortlist = buildCollegeFitShortlist({
    targets: pkg.best25Targets,
    verifications,
    targetStatuses,
  });
  if (shortlist.length === 0) {
    return action({
      actionKey: "shortlist_missing",
      title: "Restore a safe College Fit Shortlist",
      whyItMatters:
        "Safe targets exist, but no explainable shortlist could be built — resolve warnings before prioritizing schools.",
      estimatedEffort: "15 minutes",
      destinationRoute: routeFor("board", sessionId),
      ctaLabel: "Open board shortlist",
      blocking: true,
    });
  }

  // 9. Highest-priority proof gap
  const proofItems = buildProofChecklist(
    Array.isArray(pkg.missingProof) ? pkg.missingProof : [],
  );
  const highProof = proofItems.find((item) => item.priority === "High");
  if (highProof) {
    return action({
      actionKey: "proof_gap",
      title: `Add missing proof: ${highProof.whatIsMissing}`,
      whyItMatters: highProof.whyItMatters,
      estimatedEffort: "15 minutes",
      destinationRoute: routeFor("plan", sessionId),
      ctaLabel: "Fix proof gap",
      blocking: false,
    });
  }

  // 10. Drafts locked (Best 25 verification incomplete after Top Verify done)
  if (!verificationProgress.allVerified && verificationProgress.total > 0) {
    return action({
      actionKey: "drafts_locked",
      title: "Finish verifying Best 25 sources to unlock drafts",
      whyItMatters:
        "Draft copy stays locked until every Best 25 source page is confirmed current.",
      estimatedEffort: "15 minutes",
      destinationRoute: routeFor("board", sessionId),
      ctaLabel: "Unlock drafts",
      blocking: true,
    });
  }

  // 11. Draft requires personalization
  const drafts = Array.isArray(pkg.outreachDrafts) ? pkg.outreachDrafts : [];
  const hasDrafts = drafts.length > 0 || (input.draftCount ?? 0) > 0;
  if (
    verificationProgress.allVerified &&
    hasDrafts &&
    targetStatusProgress.draftReady === 0 &&
    input.personalizationComplete !== true
  ) {
    return action({
      actionKey: "draft_requires_personalization",
      title: "Personalize your first outreach draft",
      whyItMatters:
        "Unlocked drafts are templates. Personalize coach name, fit, and film details before copying anything.",
      estimatedEffort: "15 minutes",
      destinationRoute: routeFor("drafts", sessionId),
      ctaLabel: "Personalize draft",
      blocking: false,
    });
  }

  // 12. First outreach ready
  if (
    verificationProgress.allVerified &&
    targetStatusProgress.draftReady > 0 &&
    targetStatusProgress.contactedManually === 0
  ) {
    return action({
      actionKey: "first_outreach_ready",
      title: "Send your first message manually, then log it",
      whyItMatters:
        "Athlete Houze never sends recruiting messages. Copy your personalized draft outside the app, then mark contacted.",
      estimatedEffort: "5 minutes",
      destinationRoute: routeFor("drafts", sessionId),
      ctaLabel: "Open Message Studio",
      blocking: false,
    });
  }

  // 13. Follow-up due
  if (targetStatusProgress.followUpNeeded > 0) {
    return action({
      actionKey: "follow_up_due",
      title: "Work your follow-up list",
      whyItMatters:
        "Programs marked follow-up needed lose momentum if you wait without a planned check-in.",
      estimatedEffort: "5 minutes",
      destinationRoute: routeFor("board", sessionId),
      ctaLabel: "Open follow-ups",
      blocking: false,
    });
  }

  // 14. Continue next outreach wave
  return action({
    actionKey: "continue_outreach_wave",
    title: "Continue the next outreach wave on your plan",
    whyItMatters:
      "Core verification and first outreach are underway. Use the weekly plan to keep the next safe target moving without skipping confirmation steps.",
    estimatedEffort: "15 minutes",
    destinationRoute: routeFor("plan", sessionId),
    ctaLabel: "Open weekly plan",
    blocking: false,
  });
}

export function buildReadyToActChecklist(
  input: DecideRecruitingNextActionInput,
): ReadyToActItem[] {
  const pkg = input.package ?? null;
  const verifications = Array.isArray(input.verifications) ? input.verifications : [];
  const verificationProgress = input.verificationProgress;
  const progress = input.targetStatusProgress ?? emptyProgress();
  const shortlist = pkg
    ? buildCollegeFitShortlist({
        targets: pkg.best25Targets,
        verifications,
        targetStatuses: input.targetStatuses,
      })
    : [];

  const proof = assessProofLinkReadiness({ intake: input.intake ?? null });
  const filmMet = proof.filmLinkWorks;
  const profileMet = proof.profileLinkWorks;

  return [
    {
      id: "public_film_link",
      label: "Public film link works",
      met: filmMet,
    },
    {
      id: "public_profile_link",
      label: "Public profile link works",
      met: profileMet,
    },
    {
      id: "source_confirmed_current",
      label: "Source was confirmed current",
      met: Boolean(
        verificationProgress?.verified && verificationProgress.verified > 0,
      ),
    },
    {
      id: "contact_path_checked",
      label: "Contact path was checked",
      met: Boolean(
        verificationProgress?.allVerified ||
          (verificationProgress?.verified ?? 0) > 0,
      ),
    },
    {
      id: "message_personalized",
      label: "Message was personalized",
      met:
        input.personalizationComplete === true || progress.draftReady > 0,
    },
    {
      id: "shortlist_understood",
      label: "Athlete understands why the school is on the shortlist",
      met: shortlist.length > 0,
    },
    {
      id: "parent_coach_reviewed",
      label: "Parent or coach reviewed top options when appropriate",
      met: input.parentOrCoachReviewed === true,
    },
  ];
}

export function decideRecruitingNextActionFromClientPackage(
  sessionId: string | null,
  data: ClientRecruitingPackage | null | undefined,
  options?: {
    sessionUnavailable?: boolean;
    intake?: Partial<RecruitingIntakeInput> | null;
    personalizationComplete?: boolean | null;
    parentOrCoachReviewed?: boolean | null;
    sport?: string | null;
  },
): RecruitingPrimaryAction {
  if (options?.sessionUnavailable) {
    return decideRecruitingNextAction({
      sessionId,
      sessionUnavailable: true,
      sport: options.sport,
    });
  }

  return decideRecruitingNextAction({
    sessionId,
    status: data?.status,
    package: data?.package ?? null,
    verifications: data?.verifications ?? [],
    verificationProgress: data?.verificationProgress ?? null,
    targetStatuses: data?.targetStatuses ?? null,
    targetStatusProgress: data?.targetStatusProgress ?? null,
    draftCount: data?.draftCount,
    failure: data?.failure ?? null,
    intake: options?.intake,
    personalizationComplete: options?.personalizationComplete,
    parentOrCoachReviewed: options?.parentOrCoachReviewed,
    sport: options?.sport,
  });
}

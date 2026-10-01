/**
 * Manual outreach campaign stages — suggested timing only, never auto-send.
 */

import type { MessageOutcome, MessageStatus, RecruitingMessageRecord } from "./types";
import { DEFAULT_FOLLOW_UP_DAYS } from "./types";

export const CAMPAIGN_STAGES = [
  "initial_introduction",
  "questionnaire_completion_note",
  "first_follow_up",
  "athlete_update",
  "camp_or_visit_inquiry",
  "final_respectful_follow_up",
  "response_based_reply",
] as const;

export type CampaignStage = (typeof CAMPAIGN_STAGES)[number];

export const CAMPAIGN_STAGE_LABELS: Record<CampaignStage, string> = {
  initial_introduction: "Initial introduction",
  questionnaire_completion_note: "Questionnaire completion note",
  first_follow_up: "First follow-up",
  athlete_update: "Athlete update",
  camp_or_visit_inquiry: "Camp or visit inquiry",
  final_respectful_follow_up: "Final respectful follow-up",
  response_based_reply: "Response-based reply",
};

export interface CampaignStageState {
  stage: CampaignStage;
  label: string;
  available: boolean;
  blockedReason: string | null;
  suggestedTiming: string;
  requiresOutcome: MessageOutcome | MessageStatus | null;
  generateHint: string;
}

export interface CampaignSnapshot {
  currentStage: CampaignStage;
  stages: CampaignStageState[];
  nextSuggestedStage: CampaignStage | null;
  avoidContact: boolean;
  avoidReason: string | null;
}

function daysSince(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return Math.floor((Date.now() - t) / (24 * 60 * 60 * 1000));
}

/**
 * Resolve campaign stage availability from message + outcome history.
 * Does not generate messages — only decides what may be prepared next.
 */
export function resolveCampaignSnapshot(input: {
  message: RecruitingMessageRecord | null;
  hasOfficialQuestionnaire: boolean;
  hasOfficialCampOpportunity?: boolean;
  doNotUse?: boolean;
  parentReviewIncomplete?: boolean;
  hasNewAthleteUpdate?: boolean;
  recruiterAskedNoContact?: boolean;
  destinationInvalid?: boolean;
}): CampaignSnapshot {
  const { message } = input;
  const avoid =
    Boolean(input.doNotUse) ||
    Boolean(input.recruiterAskedNoContact) ||
    Boolean(input.destinationInvalid) ||
    message?.status === "do_not_use";

  const avoidReason = avoid
    ? input.recruiterAskedNoContact
      ? "Recruiter asked not to be contacted."
      : input.destinationInvalid
        ? "Official destination is no longer valid."
        : "Target is marked do not use / do not contact."
    : null;

  const sent = Boolean(message?.manuallySentAt) || message?.status === "sent_manually";
  const daysAfterSend = daysSince(message?.manuallySentAt);
  const responseReceived = message?.status === "response_received";
  const questionnaireDone = /questionnaire/i.test(message?.outcomeNotes ?? "");

  const stages: CampaignStageState[] = CAMPAIGN_STAGES.map((stage) => {
    const base = {
      stage,
      label: CAMPAIGN_STAGE_LABELS[stage],
      available: false,
      blockedReason: avoidReason,
      suggestedTiming: "",
      requiresOutcome: null as MessageOutcome | MessageStatus | null,
      generateHint: "",
    };

    if (avoid) {
      base.blockedReason = avoidReason;
      return base;
    }

    if (input.parentReviewIncomplete) {
      base.blockedReason = "Parent/guardian review is incomplete when required.";
      return base;
    }

    switch (stage) {
      case "initial_introduction":
        base.available = !sent;
        base.suggestedTiming = "When the Fit Brief and proof checklist are ready.";
        base.generateHint = "Build the first school-specific introduction.";
        base.blockedReason = sent ? "Initial message already logged as sent." : null;
        break;
      case "questionnaire_completion_note":
        base.available = sent && input.hasOfficialQuestionnaire && questionnaireDone;
        base.suggestedTiming = "After you confirm the questionnaire is completed.";
        base.requiresOutcome = "questionnaire_completed";
        base.generateHint = "Note that you completed the official questionnaire.";
        base.blockedReason = !input.hasOfficialQuestionnaire
          ? "No verified official questionnaire path."
          : !sent
            ? "Send the initial message first."
            : !questionnaireDone
              ? "Log questionnaire completed before generating this note."
              : null;
        break;
      case "first_follow_up":
        base.available =
          sent && !responseReceived && (daysAfterSend === null || daysAfterSend >= 5);
        base.suggestedTiming = `Approximately ${DEFAULT_FOLLOW_UP_DAYS} days after manual sending (suggest 5–7 days).`;
        base.requiresOutcome = "sent_manually";
        base.generateHint = "Prepare a respectful first follow-up for this school only.";
        base.blockedReason = !sent
          ? "Log sent manually before a follow-up."
          : responseReceived
            ? "A response was already logged — use response reply instead."
            : daysAfterSend !== null && daysAfterSend < 5
              ? `Wait about ${5 - daysAfterSend} more day(s) before the first follow-up.`
              : null;
        break;
      case "athlete_update":
        base.available = sent && Boolean(input.hasNewAthleteUpdate);
        base.suggestedTiming = "Only when there is a real new development.";
        base.generateHint = "Share a verified update (film, academics, accomplishment).";
        base.blockedReason = !sent
          ? "Send initial outreach first."
          : !input.hasNewAthleteUpdate
            ? "No new verified athlete development recorded."
            : null;
        break;
      case "camp_or_visit_inquiry":
        base.available = sent && Boolean(input.hasOfficialCampOpportunity);
        base.suggestedTiming = "Only when a current official event exists.";
        base.generateHint = "Ask about a verified camp or visit opportunity.";
        base.blockedReason = !input.hasOfficialCampOpportunity
          ? "No current official camp/visit evidence."
          : !sent
            ? "Send initial outreach first."
            : null;
        break;
      case "final_respectful_follow_up":
        base.available =
          sent &&
          !responseReceived &&
          (daysAfterSend === null || daysAfterSend >= 14) &&
          message?.status === "follow_up_due";
        base.suggestedTiming = "Respectful and limited — after prior follow-up with no response.";
        base.generateHint = "Prepare a final, low-pressure follow-up.";
        base.blockedReason = message?.status !== "follow_up_due"
          ? "Mark follow-up due after an earlier unanswered follow-up."
          : null;
        break;
      case "response_based_reply":
        base.available = responseReceived;
        base.suggestedTiming = "When a response is logged.";
        base.requiresOutcome = "response_received";
        base.generateHint = "Draft a reply based on the logged coach response notes.";
        base.blockedReason = responseReceived ? null : "Log response received first.";
        break;
    }

    if (!base.available && !base.blockedReason) {
      base.blockedReason = "Not appropriate yet for this school.";
    }
    return base;
  });

  let currentStage: CampaignStage = "initial_introduction";
  if (responseReceived) currentStage = "response_based_reply";
  else if (message?.status === "follow_up_due") currentStage = "first_follow_up";
  else if (sent) currentStage = "first_follow_up";

  const nextSuggestedStage =
    stages.find((s) => s.available && s.stage !== "initial_introduction")?.stage ??
    (stages.find((s) => s.stage === "initial_introduction" && s.available)?.stage ?? null);

  return {
    currentStage,
    stages,
    nextSuggestedStage,
    avoidContact: avoid,
    avoidReason,
  };
}

/** Map campaign stage to an AI assist operation when generation is requested. */
export function campaignStageToAssistOperation(
  stage: CampaignStage,
): "help_start" | "prepare_follow_up" | "prepare_update" | "strengthen_cta" {
  switch (stage) {
    case "first_follow_up":
    case "final_respectful_follow_up":
      return "prepare_follow_up";
    case "athlete_update":
      return "prepare_update";
    case "questionnaire_completion_note":
    case "camp_or_visit_inquiry":
    case "response_based_reply":
      return "strengthen_cta";
    default:
      return "help_start";
  }
}

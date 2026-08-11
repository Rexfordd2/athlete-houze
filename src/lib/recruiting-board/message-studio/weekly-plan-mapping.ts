import type { MessageStatus, RecruitingMessageRecord } from "./types";

export type MessageWeeklyPlanHints = {
  state: MessageStatus | "none";
  actions: string[];
  hrefSuffix: string;
};

/**
 * Map message workspace state to Weekly Plan athlete actions.
 */
export function mapMessageStateToWeeklyActions(
  message: RecruitingMessageRecord | null,
): MessageWeeklyPlanHints {
  if (!message) {
    return {
      state: "none",
      actions: [
        "Open one priority school.",
        "Review why it fits.",
        "Start the message.",
      ],
      hrefSuffix: "/dashboard/recruiting-board/drafts",
    };
  }

  switch (message.status) {
    case "not_started":
      return {
        state: message.status,
        actions: [
          "Open one priority school.",
          "Review why it fits.",
          "Start the message.",
        ],
        hrefSuffix: `/dashboard/recruiting-board/drafts`,
      };
    case "writing":
      return {
        state: message.status,
        actions: [
          "Finish the personal fit paragraph.",
          "Verify film/profile links.",
          "Ask AI Coach for one focused revision.",
        ],
        hrefSuffix: `/dashboard/recruiting-board/drafts`,
      };
    case "needs_athlete_review":
    case "needs_parent_review":
      return {
        state: message.status,
        actions: [
          "Review all facts.",
          "Complete the athlete checklist.",
          message.parentReviewRequired
            ? "Request parent review when required."
            : "Approve the message in your own voice.",
        ],
        hrefSuffix: `/dashboard/recruiting-board/drafts`,
      };
    case "ready_to_copy":
      return {
        state: message.status,
        actions: [
          "Verify the official destination.",
          "Copy the final message.",
          "Send manually.",
          "Log the outcome.",
        ],
        hrefSuffix: `/dashboard/recruiting-board/drafts`,
      };
    case "copied":
      return {
        state: message.status,
        actions: [
          "Send the copied message through the official path.",
          "Log sent manually when done.",
        ],
        hrefSuffix: `/dashboard/recruiting-board/drafts`,
      };
    case "sent_manually":
      return {
        state: message.status,
        actions: [
          "Record the send date if needed.",
          "Prepare a follow-up.",
          "Update target status on the Board.",
        ],
        hrefSuffix: `/dashboard/recruiting-board`,
      };
    case "follow_up_due":
      return {
        state: message.status,
        actions: [
          "Review your last message.",
          "Send a short manual follow-up if still appropriate.",
          "Log the outcome.",
        ],
        hrefSuffix: `/dashboard/recruiting-board/drafts`,
      };
    case "response_received":
      return {
        state: message.status,
        actions: [
          "Update the school status on the Board.",
          "Note what the coach asked for.",
        ],
        hrefSuffix: `/dashboard/recruiting-board`,
      };
    case "do_not_use":
      return {
        state: message.status,
        actions: ["Choose a different priority school on the Board."],
        hrefSuffix: `/dashboard/recruiting-board`,
      };
    default:
      return {
        state: "writing",
        actions: ["Continue your message in Recruiting Message Studio."],
        hrefSuffix: `/dashboard/recruiting-board/drafts`,
      };
  }
}

export function suggestedFollowUpIso(from = new Date(), days = 7): string {
  const d = new Date(from);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

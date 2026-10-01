import type {
  StakeholderDeliveryChannel,
  StakeholderDeliveryStatus,
} from "@/db/schema/athlete-graph";

export interface InvitationDelivery {
  channel: StakeholderDeliveryChannel;
  status: StakeholderDeliveryStatus;
  detail: string | null;
  message: string;
}

/**
 * Single source of truth for invitation delivery honesty.
 *
 * "Email sent" is only ever recorded when a tested provider actually accepted
 * the message. Every other path records a copyable link and says plainly that
 * no email was sent, so the athlete knows they still have to share it.
 */
export function decideInvitationDelivery(input: {
  preferEmail?: boolean;
  emailConfiguredAndTested?: boolean;
}): InvitationDelivery {
  if (!input.preferEmail) {
    return {
      channel: "copy_link",
      status: "link_ready",
      detail: null,
      message:
        "Invite link ready. Copy and share it yourself. Athlete Houze has not emailed this invite.",
    };
  }

  if (input.emailConfiguredAndTested) {
    return {
      channel: "email",
      status: "email_sent",
      detail: "provider_accepted",
      message: "Invite email sent via configured provider.",
    };
  }

  return {
    channel: "copy_link",
    status: "link_ready",
    detail: "email_unavailable_fallback_to_copy_link",
    message:
      "Email invitation is unavailable. Copy this secure link instead — no email was sent.",
  };
}

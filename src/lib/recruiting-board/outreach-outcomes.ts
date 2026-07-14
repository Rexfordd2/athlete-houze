/**
 * Manual outreach outcome options — athlete logs after sending themselves.
 * No auto-send; maps to existing TargetWorkflowStatus values.
 */

import type { TargetWorkflowStatus } from "./types";

export const OUTREACH_OUTCOME_OPTIONS = [
  {
    id: "contacted_manually",
    status: "contacted_manually" as const satisfies TargetWorkflowStatus,
    label: "I contacted them",
    hint: "You sent the message yourself outside Athlete Houze",
  },
  {
    id: "follow_up_needed",
    status: "follow_up_needed" as const satisfies TargetWorkflowStatus,
    label: "Follow-up due",
    hint: "Plan a careful follow-up — still no auto-send",
  },
  {
    id: "replied",
    status: "replied" as const satisfies TargetWorkflowStatus,
    label: "They replied",
    hint: "Log the reply outcome honestly",
  },
  {
    id: "not_a_fit",
    status: "not_a_fit" as const satisfies TargetWorkflowStatus,
    label: "Closed / not a fit",
    hint: "Stop outreach to this school",
  },
] as const;

export type OutreachOutcomeId = (typeof OUTREACH_OUTCOME_OPTIONS)[number]["id"];

export const OUTREACH_NO_AUTO_SEND =
  "Athlete Houze never auto-sends recruiting messages. Copy one draft at a time and send it yourself.";

export const OUTREACH_NO_BULK =
  "Work one school at a time. There is no bulk send, mail-merge, or spam tool.";

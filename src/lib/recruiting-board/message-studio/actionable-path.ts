import { classifyTargetPath } from "../athlete-action-state";
import { isSafeHttpUrl } from "../safety-gates";
import type { RecruitingTarget } from "../types";
import type { MessageDestinationType } from "./types";

export type ActionablePathResult = {
  actionable: boolean;
  destinationType: MessageDestinationType;
  destinationUrl: string | null;
  contactReadinessLabel: string;
  allowReadyToCopy: boolean;
  practiceOnly: boolean;
  safeActions: Array<{
    id: string;
    label: string;
    href: string | null;
  }>;
};

/**
 * Determine whether a Best target has an approved actionable messaging path.
 * Questionnaires and verified recruiting contacts are fully actionable.
 * Staff directories are approved destinations for composition with clear labeling.
 * Official program pages alone are practice-only (cannot mark ready/copy).
 */
export function resolveActionablePath(target: RecruitingTarget): ActionablePathResult {
  const pathClass = classifyTargetPath(target);
  const url = (target.bestContactUrl || "").trim();
  const hasSafeUrl = Boolean(url) && isSafeHttpUrl(url);
  const pathType = (target.bestContactPathType || "").trim().toLowerCase();

  const baseActions = [
    {
      id: "board",
      label: "Return to the Board",
      href: null as string | null,
    },
  ];

  if (!hasSafeUrl) {
    return {
      actionable: false,
      destinationType: "none",
      destinationUrl: null,
      contactReadinessLabel: "Contact path still being verified",
      allowReadyToCopy: false,
      practiceOnly: true,
      safeActions: [
        {
          id: "await",
          label: "Await verified contact path",
          href: null,
        },
        ...baseActions,
      ],
    };
  }

  if (pathClass === "questionnaire") {
    return {
      actionable: true,
      destinationType: "verified_questionnaire",
      destinationUrl: url,
      contactReadinessLabel: "Official questionnaire ready",
      allowReadyToCopy: true,
      practiceOnly: false,
      safeActions: [
        {
          id: "questionnaire",
          label: "Complete official questionnaire",
          href: url,
        },
        ...baseActions,
      ],
    };
  }

  if (pathClass === "staff_directory") {
    return {
      actionable: true,
      destinationType: "approved_staff_directory",
      destinationUrl: url,
      contactReadinessLabel: "Staff directory verified",
      allowReadyToCopy: true,
      practiceOnly: false,
      safeActions: [
        {
          id: "staff",
          label: "Review official staff directory",
          href: url,
        },
        ...baseActions,
      ],
    };
  }

  // Explicit recruiting contact path types (when engine provides them)
  if (
    /recruiting_contact|coach_email|verified_contact|direct_contact/.test(pathType)
  ) {
    return {
      actionable: true,
      destinationType: "verified_recruiting_contact",
      destinationUrl: url,
      contactReadinessLabel: "Verified recruiting contact",
      allowReadyToCopy: true,
      practiceOnly: false,
      safeActions: [
        {
          id: "contact",
          label: "Review official football page",
          href: url,
        },
        ...baseActions,
      ],
    };
  }

  if (pathClass === "official_program") {
    return {
      actionable: false,
      destinationType: "official_program_page",
      destinationUrl: url,
      contactReadinessLabel: "Contact path still being verified",
      allowReadyToCopy: false,
      practiceOnly: true,
      safeActions: [
        {
          id: "football",
          label: "Review official football page",
          href: url,
        },
        {
          id: "await",
          label: "Await verified contact path",
          href: null,
        },
        ...baseActions,
      ],
    };
  }

  return {
    actionable: false,
    destinationType: "none",
    destinationUrl: hasSafeUrl ? url : null,
    contactReadinessLabel: "Contact path still being verified",
    allowReadyToCopy: false,
    practiceOnly: true,
    safeActions: [
      {
        id: "await",
        label: "Await verified contact path",
        href: null,
      },
      ...baseActions,
    ],
  };
}

export function canCreateMessageWorkspace(input: {
  actionable: boolean;
  hasEngineDraft: boolean;
  doNotUse: boolean;
}): { allowed: boolean; mode: "full" | "practice" | "blocked"; reason: string } {
  if (input.doNotUse) {
    return {
      allowed: false,
      mode: "blocked",
      reason: "This school is marked do not use.",
    };
  }
  if (input.hasEngineDraft || input.actionable) {
    return {
      allowed: true,
      mode: input.actionable ? "full" : "practice",
      reason: input.actionable
        ? "Verified destination available."
        : "Practice draft only — cannot mark ready or copy until a verified path exists.",
    };
  }
  return {
    allowed: false,
    mode: "blocked",
    reason: "No verified destination yet. Keep researching official paths.",
  };
}

/**
 * Founding Athlete Pilot age-band conversation gate.
 *
 * Band selection only — never DOB, name, school, or other athlete fields.
 * Selection stays in React state for the current page view and is never written
 * to URLs or browser storage.
 */

export type PilotAgeBand = "under_13" | "ages_13_17" | "ages_18_plus";

export type PilotAgeBandDecision =
  | {
      ageBand: "under_13";
      pilotAvailable: false;
      initiator: "none";
      collectsInformation: false;
      headline: string;
      explanation: string;
      ctaMode: "general_parent_contact";
    }
  | {
      ageBand: "ages_13_17";
      pilotAvailable: true;
      initiator: "parent_or_guardian";
      collectsInformation: false;
      headline: string;
      explanation: string;
      ctaMode: "guardian_must_initiate";
    }
  | {
      ageBand: "ages_18_plus";
      pilotAvailable: true;
      initiator: "adult_athlete";
      collectsInformation: false;
      headline: string;
      explanation: string;
      ctaMode: "adult_may_self_initiate";
    };

const UNDER_13: PilotAgeBandDecision = {
  ageBand: "under_13",
  pilotAvailable: false,
  initiator: "none",
  collectsInformation: false,
  headline: "This pilot is not available for athletes under 13",
  explanation:
    "Athlete Houze does not collect information for users under 13. The current Founding Athlete Pilot is unavailable for this age band. A parent may use the general contact path with questions that do not include athlete personal information.",
  ctaMode: "general_parent_contact",
};

const AGES_13_17: PilotAgeBandDecision = {
  ageBand: "ages_13_17",
  pilotAvailable: true,
  initiator: "parent_or_guardian",
  collectsInformation: false,
  headline: "A parent or guardian must initiate the pilot conversation",
  explanation:
    "For athletes ages 13–17, the Founding Athlete Pilot conversation must be started by a parent or guardian. The athlete should not send the request alone.",
  ctaMode: "guardian_must_initiate",
};

const AGES_18_PLUS: PilotAgeBandDecision = {
  ageBand: "ages_18_plus",
  pilotAvailable: true,
  initiator: "adult_athlete",
  collectsInformation: false,
  headline: "An adult athlete may initiate the conversation",
  explanation:
    "Athletes 18 or older may start the Founding Athlete Pilot conversation themselves. The session tools remain session-only; no athlete profile is saved through this website.",
  ctaMode: "adult_may_self_initiate",
};

const DECISIONS: Record<PilotAgeBand, PilotAgeBandDecision> = {
  under_13: UNDER_13,
  ages_13_17: AGES_13_17,
  ages_18_plus: AGES_18_PLUS,
};

export const PILOT_AGE_BAND_OPTIONS: ReadonlyArray<{
  value: PilotAgeBand;
  label: string;
  description: string;
}> = [
  {
    value: "under_13",
    label: "Under 13",
    description: "Pilot unavailable — no information collected.",
  },
  {
    value: "ages_13_17",
    label: "Ages 13–17",
    description: "Parent or guardian must initiate.",
  },
  {
    value: "ages_18_plus",
    label: "18 or older",
    description: "Adult athlete may self-initiate.",
  },
];

export function isPilotAgeBand(value: unknown): value is PilotAgeBand {
  return value === "under_13" || value === "ages_13_17" || value === "ages_18_plus";
}

export function resolvePilotAgeBand(ageBand: PilotAgeBand): PilotAgeBandDecision {
  return DECISIONS[ageBand];
}

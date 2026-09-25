/**
 * Age-band entry boundary for saved-account onboarding.
 *
 * Collects only the band selection — never a full date of birth, name, email,
 * phone, school, or address in this phase. Under-13 must not generate an
 * identifiable analytics event.
 */

import type { AccountAgeBand, MembershipControlModel } from "./types";

export type AgeBandEntryDecision =
  | {
      ageBand: "under_13";
      allowed: false;
      controlModel: "blocked_under_13";
      nextStep: "session_only";
      headline: string;
      explanation: string;
      recovery: string;
      collectsIdentifyingInformation: false;
      mayBeginSavedAccountOnboarding: false;
      analyticsEvent: null;
    }
  | {
      ageBand: "ages_13_17";
      allowed: true;
      controlModel: "guardian_controlled";
      nextStep: "guardian_started_onboarding";
      headline: string;
      explanation: string;
      recovery: string;
      collectsIdentifyingInformation: false;
      mayBeginSavedAccountOnboarding: false;
      /** Session intake must not be persisted for the minor in this phase. */
      mayPersistAthleteSessionIntake: false;
      emailProvesLegalGuardianship: false;
      analyticsEvent: "age_band_selected_minor" | null;
    }
  | {
      ageBand: "ages_18_plus";
      allowed: true;
      controlModel: "self_controlled";
      nextStep: "adult_self_controlled_flow";
      headline: string;
      explanation: string;
      recovery: string;
      collectsIdentifyingInformation: false;
      mayBeginSavedAccountOnboarding: false;
      mayCreateSavedProfile: false;
      analyticsEvent: "age_band_selected_adult" | null;
    };

const UNDER_13: AgeBandEntryDecision = {
  ageBand: "under_13",
  allowed: false,
  controlModel: "blocked_under_13",
  nextStep: "session_only",
  headline: "Saved accounts are available for ages 13 and older",
  explanation:
    "Athlete Houze does not create saved athlete profiles or collect personal information for users under 13. You can still explore the session-only public Recruiting Board without creating an account.",
  recovery:
    "Continue with the session-only public Recruiting Board, or return when a parent or guardian age 13+ account path is appropriate.",
  collectsIdentifyingInformation: false,
  mayBeginSavedAccountOnboarding: false,
  analyticsEvent: null,
};

const AGES_13_17: AgeBandEntryDecision = {
  ageBand: "ages_13_17",
  allowed: true,
  controlModel: "guardian_controlled",
  nextStep: "guardian_started_onboarding",
  headline: "A guardian-controlled family account is required",
  explanation:
    "Ages 13–17 need a parent or guardian to start a family account before any athlete information can be saved. Controlling an email address does not prove legal guardianship.",
  recovery:
    "Ask a parent or guardian to begin the family account flow. Your current session intake stays on this device and is not saved as a private profile.",
  collectsIdentifyingInformation: false,
  mayBeginSavedAccountOnboarding: false,
  mayPersistAthleteSessionIntake: false,
  emailProvesLegalGuardianship: false,
  analyticsEvent: null,
};

const AGES_18_PLUS: AgeBandEntryDecision = {
  ageBand: "ages_18_plus",
  allowed: true,
  controlModel: "self_controlled",
  nextStep: "adult_self_controlled_flow",
  headline: "Adult self-controlled account path",
  explanation:
    "Athletes 18 or older use a self-controlled account. Saved private profiles stay disabled until legal documents, counsel approval, and production migration gates are complete.",
  recovery:
    "Review account readiness for remaining blockers, or continue using the session-only public Recruiting Board.",
  collectsIdentifyingInformation: false,
  mayBeginSavedAccountOnboarding: false,
  mayCreateSavedProfile: false,
  analyticsEvent: null,
};

const DECISIONS: Record<AccountAgeBand, AgeBandEntryDecision> = {
  under_13: UNDER_13,
  ages_13_17: AGES_13_17,
  ages_18_plus: AGES_18_PLUS,
};

export const AGE_BAND_OPTIONS: ReadonlyArray<{
  value: AccountAgeBand;
  label: string;
  description: string;
}> = [
  {
    value: "under_13",
    label: "Under 13",
    description: "Saved accounts are not available.",
  },
  {
    value: "ages_13_17",
    label: "Ages 13–17",
    description: "Guardian-controlled family account required.",
  },
  {
    value: "ages_18_plus",
    label: "18 or older",
    description: "Self-controlled adult athlete account.",
  },
];

export function isAccountAgeBand(value: unknown): value is AccountAgeBand {
  return value === "under_13" || value === "ages_13_17" || value === "ages_18_plus";
}

/** Resolve the age-band entry decision. Never accepts DOB. */
export function resolveAgeBandEntry(ageBand: AccountAgeBand): AgeBandEntryDecision {
  return DECISIONS[ageBand];
}

export function controlModelForAgeBand(
  ageBand: AccountAgeBand,
): MembershipControlModel {
  return resolveAgeBandEntry(ageBand).controlModel;
}

export function mayBeginSavedAccountOnboarding(ageBand: AccountAgeBand): boolean {
  return resolveAgeBandEntry(ageBand).mayBeginSavedAccountOnboarding;
}

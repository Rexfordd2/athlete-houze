/**
 * Fail-closed guardian-account feature flags.
 *
 * Missing, empty, or any value other than the exact string "true" disables the
 * feature. Server authorization must call these helpers — client hiding alone
 * is never sufficient. Production must never silently fall back to a mock.
 */

export const GUARDIAN_ACCOUNT_FLAG_KEYS = [
  "GUARDIAN_ACCOUNTS_ENABLED",
  "PRIVATE_PROFILE_SAVING_ENABLED",
  "GUARDIAN_INVITES_ENABLED",
  "PROFILE_UPLOADS_ENABLED",
  "COACH_SHARING_ENABLED",
  "RECRUITER_SHARING_ENABLED",
  "PUBLIC_ATHLETE_PROFILES_ENABLED",
  "SPONSOR_DISCOVERY_ENABLED",
  "AUTOMATED_OUTREACH_ENABLED",
  "NIL_DEAL_EXECUTION_ENABLED",
] as const;

export type GuardianAccountFlagKey = (typeof GUARDIAN_ACCOUNT_FLAG_KEYS)[number];

export type GuardianAccountFlags = Record<GuardianAccountFlagKey, boolean>;

export type GuardianAccountFlagEnv = Partial<
  Record<GuardianAccountFlagKey, string | undefined>
> & {
  NODE_ENV?: string;
  APP_ENV?: string;
};

function parseFailClosedFlag(value: string | undefined): boolean {
  return value?.trim() === "true";
}

/** Read every guardian-account flag. Defaults are all false. */
export function readGuardianAccountFlags(
  env: GuardianAccountFlagEnv = process.env,
): GuardianAccountFlags {
  const flags = {} as GuardianAccountFlags;
  for (const key of GUARDIAN_ACCOUNT_FLAG_KEYS) {
    flags[key] = parseFailClosedFlag(env[key]);
  }
  return flags;
}

export function isGuardianAccountFlagEnabled(
  key: GuardianAccountFlagKey,
  env: GuardianAccountFlagEnv = process.env,
): boolean {
  return parseFailClosedFlag(env[key]);
}

/** Convenience accessors — all fail closed. */
export function isGuardianAccountsEnabled(
  env: GuardianAccountFlagEnv = process.env,
): boolean {
  return isGuardianAccountFlagEnabled("GUARDIAN_ACCOUNTS_ENABLED", env);
}

export function isPrivateProfileSavingEnabled(
  env: GuardianAccountFlagEnv = process.env,
): boolean {
  return isGuardianAccountFlagEnabled("PRIVATE_PROFILE_SAVING_ENABLED", env);
}

export function isGuardianInvitesEnabled(
  env: GuardianAccountFlagEnv = process.env,
): boolean {
  return isGuardianAccountFlagEnabled("GUARDIAN_INVITES_ENABLED", env);
}

export function isProfileUploadsEnabled(
  env: GuardianAccountFlagEnv = process.env,
): boolean {
  return isGuardianAccountFlagEnabled("PROFILE_UPLOADS_ENABLED", env);
}

export function isCoachSharingEnabled(
  env: GuardianAccountFlagEnv = process.env,
): boolean {
  return isGuardianAccountFlagEnabled("COACH_SHARING_ENABLED", env);
}

export function isRecruiterSharingEnabled(
  env: GuardianAccountFlagEnv = process.env,
): boolean {
  return isGuardianAccountFlagEnabled("RECRUITER_SHARING_ENABLED", env);
}

export function isPublicAthleteProfilesEnabled(
  env: GuardianAccountFlagEnv = process.env,
): boolean {
  return isGuardianAccountFlagEnabled("PUBLIC_ATHLETE_PROFILES_ENABLED", env);
}

export function isSponsorDiscoveryEnabled(
  env: GuardianAccountFlagEnv = process.env,
): boolean {
  return isGuardianAccountFlagEnabled("SPONSOR_DISCOVERY_ENABLED", env);
}

export function isAutomatedOutreachEnabled(
  env: GuardianAccountFlagEnv = process.env,
): boolean {
  return isGuardianAccountFlagEnabled("AUTOMATED_OUTREACH_ENABLED", env);
}

export function isNilDealExecutionEnabled(
  env: GuardianAccountFlagEnv = process.env,
): boolean {
  return isGuardianAccountFlagEnabled("NIL_DEAL_EXECUTION_ENABLED", env);
}

/** Public-safe snapshot — booleans only, never raw env values. */
export function toPublicGuardianFlagSnapshot(
  env: GuardianAccountFlagEnv = process.env,
): GuardianAccountFlags {
  return readGuardianAccountFlags(env);
}

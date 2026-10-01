import {
  ECOSYSTEM_PUBLIC_DISCLAIMER,
  MOCKUP_DISCLAIMER,
  OUTCOME_DISCLAIMER,
} from "./ecosystem-data";

export {
  ECOSYSTEM_PUBLIC_DISCLAIMER,
  MOCKUP_DISCLAIMER,
  OUTCOME_DISCLAIMER,
};

export const RECRUITER_MAP_SAFETY_COPY =
  "MVP uses structured public-source contact intelligence and human-reviewed drafts. Athlete and parent contact data must come from opt-in workflows.";

export const NOT_YET_PROVEN_LABEL = "not yet proven";

export const HUMAN_REVIEW_DRAFT_LABEL =
  "Draft for human review only — not sent automatically";

export const BANNED_CLAIMS = [
  "guaranteed scholarship",
  "guaranteed nil deal",
  "guaranteed sponsor money",
  "guaranteed followers",
  "guaranteed offer",
  "guaranteed recruiting result",
  "ncaa approved",
  "compliance guaranteed",
  "injury proof",
  "prevents injury",
] as const;

export const SAFE_LANGUAGE = {
  trustLine: "Momentum, not magic.",
  notYetProven: NOT_YET_PROVEN_LABEL,
  recruiterMap: RECRUITER_MAP_SAFETY_COPY,
  humanReviewDraft: HUMAN_REVIEW_DRAFT_LABEL,
  ecosystemDisclaimer: ECOSYSTEM_PUBLIC_DISCLAIMER,
  mockupDisclaimer: MOCKUP_DISCLAIMER,
  outcomeDisclaimer: OUTCOME_DISCLAIMER,
} as const;

const REDACT_TOKEN = "[unsafe claim removed]";

export function containsBannedClaim(text: string): boolean {
  const lower = text.toLowerCase();
  return BANNED_CLAIMS.some((phrase) => lower.includes(phrase));
}

export function scanTextForBannedClaims(text: string): string[] {
  const lower = text.toLowerCase();
  return BANNED_CLAIMS.filter((phrase) => lower.includes(phrase));
}

export function redactUnsafeDemoText(text: string): string {
  let result = text;
  for (const phrase of BANNED_CLAIMS) {
    const pattern = new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    result = result.replace(pattern, REDACT_TOKEN);
  }
  return result;
}

/** @deprecated Use containsBannedClaim */
export function containsBannedPublicPhrase(text: string): boolean {
  return containsBannedClaim(text);
}

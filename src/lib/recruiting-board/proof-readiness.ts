import { isBlockedOutreachUrl, isSafeHttpUrl } from "./safety-gates";
import type { MissingProofItem, RecruitingIntakeInput } from "./types";

export type FilmStatusAnswer = "no-film" | "raw-clips" | "highlight-ready" | "full-game-ready" | string | null;

export type ProofLinkReadiness = {
  filmStatusKnown: boolean;
  filmLinkExists: boolean;
  filmLinkSyntacticallyValid: boolean;
  filmSourceVerified: boolean;
  filmLinkWorks: boolean;
  profileLinkExists: boolean;
  profileLinkSyntacticallyValid: boolean;
  profileSourceVerified: boolean;
  profileLinkWorks: boolean;
};

function trimmed(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isPrivateOrNonPublicHost(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.endsWith(".local") ||
      host.endsWith(".internal")
    ) {
      return true;
    }
    return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(host);
  } catch {
    return true;
  }
}

function linkState(raw: unknown): {
  exists: boolean;
  syntacticallyValid: boolean;
  works: boolean;
} {
  const value = trimmed(raw);
  if (!value) {
    return { exists: false, syntacticallyValid: false, works: false };
  }
  const syntacticallyValid =
    isSafeHttpUrl(value) && !isBlockedOutreachUrl(value) && !isPrivateOrNonPublicHost(value);
  return {
    exists: true,
    syntacticallyValid,
    works: syntacticallyValid,
  };
}

/**
 * Public film/profile "works" only when a safe public URL exists.
 * "No film yet" answers film status; it never satisfies Public film link works.
 */
export function assessProofLinkReadiness(input: {
  intake?: Partial<RecruitingIntakeInput> | null;
  filmStatus?: FilmStatusAnswer;
  filmSourceVerified?: boolean;
  profileSourceVerified?: boolean;
  filmSourceStale?: boolean;
  filmSourceUnreachable?: boolean;
  profileSourceStale?: boolean;
  profileSourceUnreachable?: boolean;
}): ProofLinkReadiness {
  const film = linkState(input.intake?.filmLinkOptional);
  const profile = linkState(input.intake?.profileLinkOptional);
  const filmStatus = input.filmStatus ?? null;
  const filmReachable = input.filmSourceUnreachable !== true && input.filmSourceStale !== true;
  const profileReachable =
    input.profileSourceUnreachable !== true && input.profileSourceStale !== true;
  return {
    filmStatusKnown: Boolean(filmStatus),
    filmLinkExists: film.exists,
    filmLinkSyntacticallyValid: film.syntacticallyValid,
    filmSourceVerified: input.filmSourceVerified === true && film.works && filmReachable,
    filmLinkWorks: film.works && filmReachable,
    profileLinkExists: profile.exists,
    profileLinkSyntacticallyValid: profile.syntacticallyValid,
    profileSourceVerified: input.profileSourceVerified === true && profile.works && profileReachable,
    profileLinkWorks: profile.works && profileReachable,
  };
}

function includesProofKind(items: MissingProofItem[], kind: "film" | "profile"): boolean {
  return items.some((item) => item.proofItem.toLowerCase().includes(kind));
}

/**
 * Merge durable proof rows with the two public-link requirements derived from
 * the server-owned intake snapshot. Safe for old sessions whose proof rows were
 * not written, and idempotent when the rows already exist.
 */
export function mergeMissingPublicLinkProof(input: {
  stored?: MissingProofItem[] | null;
  intake?: {
    filmLinkOptional?: string | null;
    profileLinkOptional?: string | null;
  } | null;
  athleteId?: string | null;
}): MissingProofItem[] {
  const gaps = [...(input.stored ?? [])];
  if (!input.intake) return gaps;
  const readiness = assessProofLinkReadiness({
    intake: {
      filmLinkOptional: input.intake.filmLinkOptional ?? undefined,
      profileLinkOptional: input.intake.profileLinkOptional ?? undefined,
    },
  });
  const athleteId = input.athleteId ?? "";

  if (!readiness.filmLinkWorks && !includesProofKind(gaps, "film")) {
    gaps.push({
      athleteId,
      proofItem: "Public film link",
      priority: "High",
      notes: "A usable public film URL is not stored.",
    });
  }
  if (!readiness.profileLinkWorks && !includesProofKind(gaps, "profile")) {
    gaps.push({
      athleteId,
      proofItem: "Public athlete profile",
      priority: "Medium",
      notes: "A usable public profile URL is not stored.",
    });
  }
  return gaps;
}

export function claimLimitedMissingProof(
  intake: Pick<RecruitingIntakeInput, "athleteId" | "filmLinkOptional" | "profileLinkOptional">,
): MissingProofItem[] {
  return mergeMissingPublicLinkProof({
    intake,
    athleteId: intake.athleteId,
  });
}

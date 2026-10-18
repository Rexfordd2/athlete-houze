/**
 * Athlete scope for FitMap research saves and verification requests.
 *
 * Legacy rows keep a null athlete id. They are never assigned to whichever
 * athlete happens to be active, and they do not block a sibling at the same
 * school from saving the same institution.
 */

export type ResearchListKind = "research" | "shortlist";

export type ResearchScopeInput = {
  ownerSubject: string;
  institutionPublicKey: string;
  listKind?: string | null;
  athleteId?: string | null;
};

export type ResearchIdentity = {
  ownerSubject: string;
  institutionPublicKey: string;
  listKind: ResearchListKind;
  athleteId: string | null;
};

export function researchIdentity(input: ResearchScopeInput): ResearchIdentity {
  const listKind: ResearchListKind = input.listKind === "shortlist" ? "shortlist" : "research";
  const athleteId = input.athleteId?.trim() || null;
  return {
    ownerSubject: input.ownerSubject,
    institutionPublicKey: input.institutionPublicKey,
    listKind,
    athleteId,
  };
}

export function sameResearchIdentity(
  row: { ownerSubject: string; institutionPublicKey: string; listKind: string; athleteId?: string | null },
  identity: ResearchIdentity,
): boolean {
  return (
    row.ownerSubject === identity.ownerSubject &&
    row.institutionPublicKey === identity.institutionPublicKey &&
    row.listKind === identity.listKind &&
    (row.athleteId ?? null) === identity.athleteId
  );
}

export function researchRowVisibleToAthlete(
  row: { ownerSubject: string; athleteId?: string | null },
  ownerSubject: string,
  athleteId: string,
): boolean {
  return row.ownerSubject === ownerSubject && row.athleteId === athleteId;
}

export type ResearchAccessDecision =
  | { ok: true; athleteId: string }
  | { ok: false; status: 400 | 409; code: "ATHLETE_REQUIRED" | "STALE_ATHLETE" };

/**
 * The requested athlete must be the signed-in user's active athlete.
 * Authorization is decided separately. This only rejects a missing id and a
 * write or read opened for an athlete who is no longer active.
 */
export function researchAccessDecision(input: {
  athleteId: string | null | undefined;
  activeAthleteId: string | null | undefined;
}): ResearchAccessDecision {
  const athleteId = input.athleteId?.trim() || "";
  if (!athleteId) {
    return { ok: false, status: 400, code: "ATHLETE_REQUIRED" };
  }
  const activeAthleteId = input.activeAthleteId?.trim() || "";
  if (!activeAthleteId || athleteId !== activeAthleteId) {
    return { ok: false, status: 409, code: "STALE_ATHLETE" };
  }
  return { ok: true, athleteId };
}

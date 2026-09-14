export class OpportunityOwnershipError extends Error {
  constructor(message = "Position opportunity requires an athlete or recruiting session owner.") {
    super(message);
    this.name = "OpportunityOwnershipError";
  }
}

export type OpportunityOwner = {
  athleteId: string | null;
  sessionId: string | null;
};

/**
 * Either athlete ownership or session ownership is valid.
 * Neither owner is invalid. Both owners together are valid.
 */
export function normalizeOpportunityOwner(input: {
  athleteId?: string | null;
  sessionId?: string | null;
}): OpportunityOwner {
  const athleteId = input.athleteId?.trim() || null;
  const sessionId = input.sessionId?.trim() || null;
  if (!athleteId && !sessionId) {
    throw new OpportunityOwnershipError();
  }
  return { athleteId, sessionId };
}

export function isValidOpportunityOwner(input: {
  athleteId?: string | null;
  sessionId?: string | null;
}): boolean {
  try {
    normalizeOpportunityOwner(input);
    return true;
  } catch {
    return false;
  }
}

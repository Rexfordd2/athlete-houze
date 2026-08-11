import type { AgeGateValue } from "./types";

/**
 * Product age posture (not a legal COPPA determination).
 * Blocks durable save/share for self-attested under-13.
 */
export function evaluateAgeGate(
  ageGate: AgeGateValue | null | undefined,
): { ok: true } | { ok: false; reason: string } {
  if (!ageGate) {
    return {
      ok: false,
      reason: "Confirm an age attestation before saving or sharing.",
    };
  }
  if (ageGate === "under_thirteen") {
    return {
      ok: false,
      reason:
        "Under-13 athletes cannot create a durable board or share link here. A parent/guardian can submit a privacy request instead.",
    };
  }
  if (ageGate === "prefer_not") {
    return {
      ok: false,
      reason:
        "Age attestation is required before saving or sharing youth-facing data.",
    };
  }
  return { ok: true };
}

export function isYouthGuardianRequired(input: {
  youthPath: boolean;
  guardianAcknowledged: boolean;
}): { ok: true } | { ok: false; reason: string } {
  if (input.youthPath && !input.guardianAcknowledged) {
    return {
      ok: false,
      reason:
        "Parent/guardian path acknowledgment is required for high-school athletes before saving.",
    };
  }
  return { ok: true };
}

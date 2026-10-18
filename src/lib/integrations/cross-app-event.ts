/**
 * Local acceptance checks for a cross-app event.
 *
 * This does not replace `appReportSchema`. Callers that already ingest
 * through the intelligence spine keep that contract. These checks cover the
 * ecosystem rules that schema version 1.0.0 does not state by itself:
 * trusted origin, stable athlete mapping, sport, idempotency, replay,
 * evidence class, consent, and the products that must not look connected.
 */

export const CROSS_APP_SOURCES = [
  "gamespeed",
  "vanta",
  "nil_roster",
  "secrets_to_athleticism",
  "nil_base",
] as const;

export type CrossAppSource = (typeof CROSS_APP_SOURCES)[number];

export type CrossAppEventInput = {
  source: string;
  origin?: string | null;
  signaturePresent?: boolean;
  trustedOrigin?: boolean;
  athleteId?: string | null;
  email?: string | null;
  sport?: string | null;
  activity?: string | null;
  sourceEventId?: string | null;
  occurredAt?: string | null;
  idempotencyKey?: string | null;
  seenIdempotencyKeys?: readonly string[];
  evidenceClass?: string | null;
  confidence?: number | null;
  reviewStatus?: string | null;
  consentGranted?: boolean | null;
  scope?: string | null;
  sourceVersion?: string | null;
  payload?: Record<string, unknown> | null;
};

export type CrossAppEventAssessment = {
  accepted: boolean;
  connected: false;
  code: string;
  reason: string;
};

const ATHLETE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HEALTH_KEY = /health|injury|medical|diagnosis|illness|phi|body.?comp/i;

const EVIDENCE_BY_SOURCE: Record<CrossAppSource, readonly string[]> = {
  gamespeed: ["practice_round"],
  vanta: ["movement_assessment"],
  nil_roster: ["recruiting_opportunity", "nil_opportunity"],
  secrets_to_athleticism: ["learning_completion"],
  nil_base: [],
};

function reject(code: string, reason: string): CrossAppEventAssessment {
  return { accepted: false, connected: false, code, reason };
}

function payloadHasHealth(payload: Record<string, unknown> | null | undefined): boolean {
  if (!payload) return false;
  return Object.keys(payload).some((key) => HEALTH_KEY.test(key));
}

function payloadClaimsMerit(payload: Record<string, unknown> | null | undefined): boolean {
  if (!payload) return false;
  return (
    payload.verifiedAthleticMerit === true ||
    payload.scholarshipLikelihood != null ||
    payload.blendedAthleticismScore != null ||
    payload.universalAthleticismScore != null ||
    payload.guaranteedIncome === true
  );
}

/**
 * Assess one event. Accepted events are still not Connected: connection is a
 * per-athlete fact proven by a permitted stored delivery, not by this check.
 */
export function assessCrossAppEvent(
  input: CrossAppEventInput,
  now = Date.now(),
): CrossAppEventAssessment {
  if (!CROSS_APP_SOURCES.includes(input.source as CrossAppSource)) {
    return reject("unknown_source", "This source is not in the ecosystem contract.");
  }
  const source = input.source as CrossAppSource;

  if (source === "nil_base") {
    return reject(
      "planned",
      "NIL Base stays Planned until a separate approved contract exists. This event is not stored and the athlete is not Connected.",
    );
  }

  if (input.email?.trim()) {
    return reject(
      "email_pairing_rejected",
      "Athletes are not paired by email. Use the stable athlete id from an authorized link.",
    );
  }

  if (!input.trustedOrigin && !input.signaturePresent) {
    return reject("untrusted_origin", "The event needs a signed payload or a trusted origin.");
  }

  if (!input.athleteId || !ATHLETE_ID.test(input.athleteId)) {
    return reject("athlete_mapping_required", "A stable athlete id is required.");
  }

  if (!input.sport?.trim() || !input.activity?.trim()) {
    return reject("sport_activity_required", "Sport and activity are required.");
  }

  if (!input.sourceEventId?.trim() || !input.idempotencyKey?.trim()) {
    return reject("idempotency_required", "Source event id and idempotency key are required.");
  }

  if (input.seenIdempotencyKeys?.includes(input.idempotencyKey)) {
    return reject("replayed", "This idempotency key was already accepted.");
  }

  const occurred = input.occurredAt ? Date.parse(input.occurredAt) : Number.NaN;
  if (!Number.isFinite(occurred)) {
    return reject("timestamp_required", "An ISO-8601 occurredAt timestamp is required.");
  }
  const skewMs = Math.abs(now - occurred);
  if (skewMs > 1000 * 60 * 60 * 24) {
    return reject("replay_window", "The event is outside the one-day replay window.");
  }

  const allowed = EVIDENCE_BY_SOURCE[source];
  if (!input.evidenceClass || !allowed.includes(input.evidenceClass)) {
    return reject(
      "evidence_class",
      `Evidence class must be one of: ${allowed.join(", ")}.`,
    );
  }

  if (input.confidence == null || input.confidence < 0 || input.confidence > 1) {
    return reject("confidence_required", "Confidence must be a number from 0 to 1.");
  }

  if (input.consentGranted !== true || !input.scope?.trim()) {
    return reject("consent_required", "Consent and a sharing scope are required.");
  }

  if (!input.sourceVersion?.trim()) {
    return reject("source_version_required", "A source version is required.");
  }

  if (payloadHasHealth(input.payload)) {
    return reject(
      "health_restricted",
      "Health details are not accepted on this contract.",
    );
  }

  if (payloadClaimsMerit(input.payload)) {
    return reject(
      "merit_claim_rejected",
      "Practice, movement, or opportunity evidence is not verified athletic merit, a scholarship likelihood, or income.",
    );
  }

  if (source === "secrets_to_athleticism") {
    return {
      accepted: true,
      connected: false,
      code: "completion_only",
      reason:
        "Completion-only handoff accepted for review. Secrets of Athleticism stays Not connected until a permitted source delivery is stored.",
    };
  }

  if (source === "gamespeed" && input.reviewStatus === "verified_merit") {
    return reject(
      "practice_not_merit",
      "A GameSpeed practice round is source-attested practice, not verified athletic merit.",
    );
  }

  if (source === "vanta" && !input.reviewStatus?.trim()) {
    return reject(
      "review_status_required",
      "Vanta evidence needs an actual review status. It is not a universal athleticism score.",
    );
  }

  return {
    accepted: true,
    connected: false,
    code: "accepted_not_connected",
    reason:
      "Event shape is acceptable for a later authorized ingest. This check does not mark the athlete Connected.",
  };
}

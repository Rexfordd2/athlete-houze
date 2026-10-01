/**
 * NIL Roster evidence must never carry private commercial fields into public
 * Passports or college drafts. Opportunity activity is not athletic merit
 * and is not guaranteed earnings.
 */

const COMMERCIAL_KEY_RE =
  /(amount|payment|compensation|valuation|earnings|contract|invoice|dealvalue|deal_value|fee|salary|contactemail|contact_email|contactphone|contact_phone|businesscontact|business_contact|advisorEmail|advisor_email|phone|ssn)/i;

const COMMERCIAL_METRIC_KEYS = new Set([
  "amount",
  "dealAmount",
  "deal_value",
  "valueEstimate",
  "value_estimate",
  "compensation",
  "guaranteedEarnings",
  "expectedEarnings",
  "contractValue",
]);

export const NIL_CANARY_EXTERNAL_ID_RE = /^nil-canary-[A-Za-z0-9._:-]+$/;

export function isNilCanaryExternalId(externalAthleteId: string): boolean {
  return NIL_CANARY_EXTERNAL_ID_RE.test(externalAthleteId);
}

export function isNilCanaryReport(input: {
  externalAthleteId?: string | null;
  payload?: Record<string, unknown> | null;
  linkedBy?: string | null;
  sourceEnvironment?: string | null;
}): boolean {
  if (input.linkedBy === "operator_canary") return true;
  if (input.externalAthleteId && isNilCanaryExternalId(input.externalAthleteId)) {
    return true;
  }
  const attributes = isRecord(input.payload?.attributes)
    ? input.payload.attributes
    : {};
  return attributes.synthetic_test_data === true;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function stripCommercialKeys(
  record: Record<string, unknown>,
): Record<string, unknown> {
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (COMMERCIAL_KEY_RE.test(key) || COMMERCIAL_METRIC_KEYS.has(key)) {
      continue;
    }
    if (isRecord(value)) {
      next[key] = stripCommercialKeys(value);
    } else if (Array.isArray(value)) {
      next[key] = value.map((item) =>
        isRecord(item) ? stripCommercialKeys(item) : item,
      );
    } else {
      next[key] = value;
    }
  }
  return next;
}

export function sanitizeNilRosterPayload(
  payload: Record<string, unknown>,
): Record<string, unknown> {
  const cleaned = stripCommercialKeys(payload);
  const metrics = isRecord(cleaned.metrics) ? { ...cleaned.metrics } : {};
  for (const key of Object.keys(metrics)) {
    if (COMMERCIAL_KEY_RE.test(key) || COMMERCIAL_METRIC_KEYS.has(key)) {
      delete metrics[key];
    }
  }
  const attributes = isRecord(cleaned.attributes) ? { ...cleaned.attributes } : {};
  delete attributes.contract;
  delete attributes.contracts;
  delete attributes.businessContacts;
  delete attributes.contacts;

  return {
    ...cleaned,
    metrics,
    attributes: {
      ...attributes,
      notAthleticMerit: true,
      notGuaranteedEarnings: true,
    },
  };
}

export function publicSafeNilSummary(payload: Record<string, unknown>): string {
  const status =
    (isRecord(payload.metrics) && typeof payload.metrics.status === "string"
      ? payload.metrics.status
      : null) ??
    (isRecord(payload.attributes) && typeof payload.attributes.status === "string"
      ? payload.attributes.status
      : null);
  const category =
    (isRecord(payload.metrics) && typeof payload.metrics.category === "string"
      ? payload.metrics.category
      : null) ??
    (isRecord(payload.attributes) && typeof payload.attributes.category === "string"
      ? payload.attributes.category
      : null);
  const parts = ["NIL opportunity activity"];
  if (status) parts.push(`status ${status}`);
  if (category) parts.push(`category ${category}`);
  return `${parts.join(" · ")}. Not athletic merit and not guaranteed earnings.`;
}

export function forceNilOpportunityConsent(input: {
  sharingScope?: string;
  enrollmentKind: "canary" | "production";
}): {
  athleteConsent?: boolean;
  sharingScope: "internal" | "support_team" | "restricted";
} {
  if (input.enrollmentKind === "canary") {
    return { athleteConsent: true, sharingScope: "support_team" };
  }
  return { athleteConsent: true, sharingScope: "restricted" };
}

export const NIL_COMMERCIAL_ATTRIBUTE_KEYS = [
  "financial_record",
  "deal_amount",
  "deal_value",
  "nil_contract",
  "business_contact",
  "nil_compensation",
] as const;

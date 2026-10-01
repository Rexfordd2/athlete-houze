/**
 * Athlete Houze -> NIL Roster recruiting transfer contract, schema 1.0.0.
 *
 * Route: POST /api/integrations/athlete-houze/recruiting-events
 * Auth: HMAC SHA-256 over `${timestamp}.${rawBody}` (same construction as
 * app-report ingest). Production source environments are not accepted.
 */
import { signAppReportBody, verifyHmacSignature } from "@/lib/intelligence-spine/auth";

export const RECRUITING_TRANSFER_SCHEMA = "1.0.0" as const;
export const RECRUITING_TRANSFER_ROUTE =
  "/api/integrations/athlete-houze/recruiting-events";
export const RECRUITING_TRANSFER_EVENT_TYPE = "recruiting.change.recorded" as const;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TOKEN_RE = /^[A-Za-z0-9:_-]{8,120}$/;
const PRIVATE_KEY_RE =
  /email|phone|parent|guardian|address|amount|secret|token|password|ssn|birth/i;

export type ShortlistDecision = "interested" | "pass" | "hold";

export type RecruitingTransferEvent = {
  schemaVersion: typeof RECRUITING_TRANSFER_SCHEMA;
  eventId: string;
  idempotencyKey: string;
  eventType: typeof RECRUITING_TRANSFER_EVENT_TYPE;
  sourceApp: "athlete_houze";
  sourceEnvironment: "local" | "test" | "development";
  houzeAthleteId: string;
  externalAthleteId: string;
  changeKey: string;
  sourceRevision: number;
  occurredAt: string;
  recruitingChange: {
    kind: "shortlist_decision";
    decision: ShortlistDecision;
    programKey: string;
    programName: string;
  };
};

export type AuthorizedRecruitingSummary = {
  changeKey: string;
  sourceRevision: number;
  kind: "shortlist_decision";
  decision: ShortlistDecision;
  programKey: string;
  programName: string;
  headline: string;
  nilRecordId: string;
};

export type RecruitingTransferAck = {
  acknowledged: true;
  duplicate: boolean;
  stale: boolean;
  nilRecordId: string;
  appliedRevision: number;
  authorizedSummary: AuthorizedRecruitingSummary;
};

export type ContractError = { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function privateKeys(value: unknown, path = ""): string[] {
  if (!value || typeof value !== "object") return [];
  const found: string[] = [];
  for (const [key, child] of Object.entries(value)) {
    const next = path ? `${path}.${key}` : key;
    if (PRIVATE_KEY_RE.test(key)) found.push(next);
    found.push(...privateKeys(child, next));
  }
  return found;
}

export function authorizedSummaryFor(
  event: RecruitingTransferEvent,
  nilRecordId: string,
  sourceRevision = event.sourceRevision,
): AuthorizedRecruitingSummary {
  return {
    changeKey: event.changeKey,
    sourceRevision,
    kind: "shortlist_decision",
    decision: event.recruitingChange.decision,
    programKey: event.recruitingChange.programKey,
    programName: event.recruitingChange.programName,
    headline: `Shortlist decision recorded for ${event.recruitingChange.programName}`,
    nilRecordId,
  };
}

export function parseRecruitingTransferEvent(
  value: unknown,
): { ok: true; event: RecruitingTransferEvent } | ContractError {
  if (!isRecord(value)) return { ok: false, error: "body must be an object" };
  const leaked = privateKeys(value);
  if (leaked.length > 0) {
    return { ok: false, error: "private fields are not accepted" };
  }
  if (value.schemaVersion !== RECRUITING_TRANSFER_SCHEMA) {
    return { ok: false, error: "unsupported schemaVersion" };
  }
  if (value.eventType !== RECRUITING_TRANSFER_EVENT_TYPE) {
    return { ok: false, error: "unsupported eventType" };
  }
  if (value.sourceApp !== "athlete_houze") {
    return { ok: false, error: "sourceApp must be athlete_houze" };
  }
  if (
    value.sourceEnvironment !== "local" &&
    value.sourceEnvironment !== "test" &&
    value.sourceEnvironment !== "development"
  ) {
    return { ok: false, error: "sourceEnvironment is not enabled" };
  }
  if (typeof value.eventId !== "string" || !TOKEN_RE.test(value.eventId)) {
    return { ok: false, error: "invalid eventId" };
  }
  if (
    typeof value.idempotencyKey !== "string" ||
    !TOKEN_RE.test(value.idempotencyKey)
  ) {
    return { ok: false, error: "invalid idempotencyKey" };
  }
  if (typeof value.houzeAthleteId !== "string" || !UUID_RE.test(value.houzeAthleteId)) {
    return { ok: false, error: "invalid houzeAthleteId" };
  }
  if (
    typeof value.externalAthleteId !== "string" ||
    value.externalAthleteId.length < 1 ||
    value.externalAthleteId.length > 120 ||
    value.externalAthleteId.includes("@")
  ) {
    return { ok: false, error: "invalid externalAthleteId" };
  }
  if (typeof value.changeKey !== "string" || !TOKEN_RE.test(value.changeKey)) {
    return { ok: false, error: "invalid changeKey" };
  }
  if (
    typeof value.sourceRevision !== "number" ||
    !Number.isInteger(value.sourceRevision) ||
    value.sourceRevision < 1 ||
    value.sourceRevision > 1_000_000_000
  ) {
    return { ok: false, error: "invalid sourceRevision" };
  }
  if (typeof value.occurredAt !== "string" || Number.isNaN(Date.parse(value.occurredAt))) {
    return { ok: false, error: "invalid occurredAt" };
  }
  if (!isRecord(value.recruitingChange)) {
    return { ok: false, error: "recruitingChange is required" };
  }
  const change = value.recruitingChange;
  if (change.kind !== "shortlist_decision") {
    return { ok: false, error: "unsupported recruiting change" };
  }
  if (change.decision !== "interested" && change.decision !== "pass" && change.decision !== "hold") {
    return { ok: false, error: "invalid decision" };
  }
  if (typeof change.programKey !== "string" || !TOKEN_RE.test(change.programKey)) {
    return { ok: false, error: "invalid programKey" };
  }
  if (
    typeof change.programName !== "string" ||
    change.programName.trim().length < 2 ||
    change.programName.length > 80
  ) {
    return { ok: false, error: "invalid programName" };
  }
  return {
    ok: true,
    event: {
      schemaVersion: RECRUITING_TRANSFER_SCHEMA,
      eventId: value.eventId,
      idempotencyKey: value.idempotencyKey,
      eventType: RECRUITING_TRANSFER_EVENT_TYPE,
      sourceApp: "athlete_houze",
      sourceEnvironment: value.sourceEnvironment,
      houzeAthleteId: value.houzeAthleteId,
      externalAthleteId: value.externalAthleteId,
      changeKey: value.changeKey,
      sourceRevision: value.sourceRevision,
      occurredAt: value.occurredAt,
      recruitingChange: {
        kind: "shortlist_decision",
        decision: change.decision,
        programKey: change.programKey,
        programName: change.programName.trim(),
      },
    },
  };
}

export function assertDevelopmentTransferTarget(rawUrl: string): URL {
  if (process.env.APP_ENV === "production") {
    throw new Error("recruiting transfer sender is disabled when APP_ENV=production");
  }
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("recruiting transfer URL is invalid");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("recruiting transfer URL protocol is refused");
  }
  if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
    throw new Error("recruiting transfer sender refuses non-local targets");
  }
  if (url.pathname !== RECRUITING_TRANSFER_ROUTE) {
    throw new Error(
      `recruiting transfer sender requires ${RECRUITING_TRANSFER_ROUTE}`,
    );
  }
  return url;
}

export function signRecruitingTransferBody(
  rawBody: string,
  timestampSeconds: number,
  secret: string,
): { timestamp: string; signature: string } {
  return {
    timestamp: String(timestampSeconds),
    signature: `sha256=${signAppReportBody(rawBody, timestampSeconds, secret)}`,
  };
}

export function verifyRecruitingTransferRequest(opts: {
  rawBody: string;
  signatureHeader: string | null | undefined;
  timestampHeader: string | null | undefined;
  secret: string;
  nowMs?: number;
}): { ok: true } | { ok: false; errorCode: string } {
  return verifyHmacSignature({
    rawBody: opts.rawBody,
    signatureHeader: opts.signatureHeader,
    timestampHeader: opts.timestampHeader,
    secret: opts.secret,
    nowMs: opts.nowMs,
  });
}

/**
 * HTTP delivery from the Houze outbox to the NIL Roster recruiting-events route.
 * A missing or dropped acknowledgement leaves the row pending.
 */
import {
  assertDevelopmentTransferTarget,
  parseRecruitingTransferEvent,
  signRecruitingTransferBody,
  type RecruitingTransferAck,
} from "./contract";
import {
  listPendingEventIds,
  markDelivered,
  markDeliveryAttempt,
  markDeliveryError,
} from "./houze-outbox";
import type { Queryable } from "./nil-receiver";

export type DeliverResult = {
  eventId: string;
  delivered: boolean;
  duplicate: boolean | null;
  attemptCount: number;
  error: string | null;
};

function isAck(value: unknown): value is RecruitingTransferAck {
  if (!value || typeof value !== "object") return false;
  const ack = value as Partial<RecruitingTransferAck>;
  return (
    ack.acknowledged === true &&
    typeof ack.nilRecordId === "string" &&
    typeof ack.appliedRevision === "number" &&
    Boolean(ack.authorizedSummary)
  );
}

export async function deliverOutboxEvent(
  sql: Queryable,
  input: {
    eventId: string;
    targetUrl: string;
    secret: string;
    fetchImpl?: typeof fetch;
    dropAck?: boolean;
    nowMs?: number;
  },
): Promise<DeliverResult> {
  const target = assertDevelopmentTransferTarget(input.targetUrl);
  const pending = await markDeliveryAttempt(sql, input.eventId);
  const payload =
    typeof pending.payload === "string" ? JSON.parse(pending.payload) : pending.payload;
  const parsed = parseRecruitingTransferEvent(payload);
  if (!parsed.ok) {
    await markDeliveryError(sql, input.eventId, parsed.error);
    return {
      eventId: input.eventId,
      delivered: false,
      duplicate: null,
      attemptCount: pending.attempt_count,
      error: parsed.error,
    };
  }
  const body = JSON.stringify(parsed.event);
  const timestampSeconds = Math.floor((input.nowMs ?? Date.now()) / 1000);
  const signed = signRecruitingTransferBody(body, timestampSeconds, input.secret);
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-ah-timestamp": signed.timestamp,
    "x-ah-signature": signed.signature,
  };
  if (input.dropAck) headers["x-ah-dev-drop-ack"] = "1";
  const fetchImpl = input.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(target.toString(), {
      method: "POST",
      headers,
      body,
    });
    const text = await response.text();
    if (!response.ok) {
      await markDeliveryError(sql, input.eventId, `HTTP ${response.status}`);
      return {
        eventId: input.eventId,
        delivered: false,
        duplicate: null,
        attemptCount: pending.attempt_count,
        error: `HTTP ${response.status}`,
      };
    }
    let ack: unknown;
    try {
      ack = JSON.parse(text);
    } catch {
      await markDeliveryError(sql, input.eventId, "acknowledgement was not JSON");
      return {
        eventId: input.eventId,
        delivered: false,
        duplicate: null,
        attemptCount: pending.attempt_count,
        error: "acknowledgement was not JSON",
      };
    }
    if (!isAck(ack)) {
      await markDeliveryError(sql, input.eventId, "acknowledgement missing");
      return {
        eventId: input.eventId,
        delivered: false,
        duplicate: null,
        attemptCount: pending.attempt_count,
        error: "acknowledgement missing",
      };
    }
    await markDelivered(sql, input.eventId, {
      nilRecordId: ack.nilRecordId,
      authorizedSummary: ack.authorizedSummary,
    });
    return {
      eventId: input.eventId,
      delivered: true,
      duplicate: ack.duplicate,
      attemptCount: pending.attempt_count,
      error: null,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "transport error";
    await markDeliveryError(sql, input.eventId, message);
    return {
      eventId: input.eventId,
      delivered: false,
      duplicate: null,
      attemptCount: pending.attempt_count,
      error: message,
    };
  }
}

export async function replayPendingEvents(
  sql: Queryable,
  input: {
    targetUrl: string;
    secret: string;
    fetchImpl?: typeof fetch;
  },
): Promise<DeliverResult[]> {
  const ids = await listPendingEventIds(sql);
  const results: DeliverResult[] = [];
  for (const eventId of ids) {
    results.push(
      await deliverOutboxEvent(sql, {
        eventId,
        targetUrl: input.targetUrl,
        secret: input.secret,
        fetchImpl: input.fetchImpl,
      }),
    );
  }
  return results;
}

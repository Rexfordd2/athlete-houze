import type { AppReportRow } from "@/db/schema";

/**
 * Distinct NIL opportunity revisions must stay distinct. Retries of the same
 * immutable revision deduplicate. A later return to an earlier status is a
 * new revision, not a duplicate of the first.
 */

export function nilOpportunityRevisionIdentity(input: {
  sourceRecordId: string;
  status: string;
  category: string;
  sourceRevision: string;
}): string {
  return [
    "nil.opportunity.updated",
    input.sourceRecordId,
    input.sourceRevision,
  ].join("|");
}

export function sourceRevisionFromPayload(
  payload: Record<string, unknown> | null | undefined,
): string | null {
  const attributes =
    payload && typeof payload.attributes === "object" && payload.attributes
      ? (payload.attributes as Record<string, unknown>)
      : {};
  const provenanceRevision =
    payload && typeof payload === "object"
      ? (payload as { sourceRevision?: unknown }).sourceRevision
      : undefined;
  const value = attributes.sourceRevision ?? provenanceRevision;
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function occurredAtMs(value: Date | string): number {
  return value instanceof Date ? value.getTime() : Date.parse(value);
}

/**
 * Current opportunity view is the newest occurredAt for a source record.
 * Delayed older events remain stored but do not become current.
 */
export function currentNilOpportunityReport(
  reports: AppReportRow[],
  sourceRecordId?: string,
): AppReportRow | undefined {
  const matching = reports.filter((report) => {
    if (report.eventType !== "nil.opportunity.updated") return false;
    if (!sourceRecordId) return true;
    const provenance = (report.provenance ?? {}) as Record<string, unknown>;
    return provenance.sourceRecordId === sourceRecordId;
  });
  return [...matching].sort(
    (a, b) => occurredAtMs(b.occurredAt) - occurredAtMs(a.occurredAt),
  )[0];
}

export function isStaleNilOpportunityDelivery(opts: {
  incomingOccurredAt: Date | string;
  currentOccurredAt: Date | string | null;
}): boolean {
  if (!opts.currentOccurredAt) return false;
  return occurredAtMs(opts.incomingOccurredAt) < occurredAtMs(opts.currentOccurredAt);
}

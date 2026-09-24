import type { DbExecutor } from "@/db/client";
import { athleteSignals } from "@/db/schema/access";
import type { AthleteSignal } from "./signals";

/**
 * Persist normalized signals. Unique identity_key makes retries idempotent.
 */
export async function persistAthleteSignals(
  db: DbExecutor,
  signals: AthleteSignal[],
): Promise<{ written: number }> {
  if (signals.length === 0) return { written: 0 };
  const values = signals.map((signal) => ({
    athleteId: signal.athleteId,
    source: signal.source,
    sourceRecordId: signal.sourceRecordId,
    category: signal.category,
    signalType: signal.signalType,
    valueNumber: typeof signal.value === "number" ? signal.value : null,
    valueText:
      typeof signal.value === "string" || typeof signal.value === "boolean"
        ? String(signal.value)
        : null,
    units: signal.units,
    occurredAt: new Date(signal.timestamp),
    ingestedAt: new Date(signal.ingestedAt),
    confidence: signal.confidence,
    freshness: signal.freshness,
    sourceUrl: signal.sourceUrl,
    visibility: signal.visibility,
    version: signal.version,
    eventId: signal.eventId,
    identityKey: signal.identityKey,
    metadata: signal.metadata,
  }));

  const inserted = await db
    .insert(athleteSignals)
    .values(values)
    .onConflictDoNothing()
    .returning({ id: athleteSignals.id });

  return { written: inserted.length };
}

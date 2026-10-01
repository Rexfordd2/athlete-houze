/**
 * Recruit FitMap → Athlete Houze signal adapter.
 *
 * FitMap remains a recruiting-domain product. This module is the only
 * allowed bridge into canonical Athlete Signals. Athlete Graph,
 * Intelligence, Campus Access, and entitlements must not import FitMap
 * stores, engines, or football-identity code.
 */

import {
  freshnessFromTimestamp,
  signalIdentityKey,
  type AthleteSignal,
} from "@/lib/integrations";

export type FitMapSignalDecision = {
  id: string;
  organizationName: string;
  decision: string;
  updatedAt: string;
};

export type FitMapSignalInput = {
  athleteId: string;
  decisions: FitMapSignalDecision[];
  valuedTraits?: string[];
};

function traitSignal(
  athleteId: string,
  trait: string,
  at: string,
): AthleteSignal {
  const sourceRecordId = `trait:${trait}`;
  return {
    athleteId,
    source: "recruiting_fitmap",
    sourceRecordId,
    category: "recruiting",
    signalType: "recruiting_fitmap.valued_trait",
    value: trait,
    units: null,
    timestamp: at,
    effectivePeriod: null,
    confidence: 0.7,
    freshness: freshnessFromTimestamp(at),
    sourceUrl: null,
    metadata: { eventType: "recruiting.fitmap.trait" },
    visibility: "support_team",
    ingestedAt: at,
    version: 1,
    eventId: `fitmap-trait-${athleteId}-${trait}`,
    identityKey: signalIdentityKey({
      athleteId,
      source: "recruiting_fitmap",
      sourceRecordId,
      signalType: "recruiting_fitmap.valued_trait",
    }),
  };
}

/**
 * Translate saved FitMap shortlist/decision facts into AthleteSignals.
 * Empty FitMap input yields no signals — Graph still works without it.
 */
export function fitMapSignalsFromSnapshot(input: FitMapSignalInput): AthleteSignal[] {
  const signals: AthleteSignal[] = [];
  const latest =
    input.decisions
      .map((row) => row.updatedAt)
      .sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? new Date().toISOString();

  if (input.decisions.length > 0) {
    signals.push({
      athleteId: input.athleteId,
      source: "recruiting_fitmap",
      sourceRecordId: "shortlist",
      category: "recruiting",
      signalType: "recruiting_fitmap.shortlist_count",
      value: input.decisions.length,
      units: "count",
      timestamp: latest,
      effectivePeriod: null,
      confidence: 0.85,
      freshness: freshnessFromTimestamp(latest),
      sourceUrl: null,
      metadata: {
        eventType: "recruiting.fitmap.shortlist",
        organizationNames: input.decisions.map((row) => row.organizationName),
      },
      visibility: "support_team",
      ingestedAt: latest,
      version: 1,
      eventId: `fitmap-shortlist-${input.athleteId}`,
      identityKey: signalIdentityKey({
        athleteId: input.athleteId,
        source: "recruiting_fitmap",
        sourceRecordId: "shortlist",
        signalType: "recruiting_fitmap.shortlist_count",
      }),
    });
  }

  for (const decision of input.decisions) {
    signals.push({
      athleteId: input.athleteId,
      source: "recruiting_fitmap",
      sourceRecordId: decision.id,
      category: "recruiting",
      signalType: `recruiting_fitmap.decision.${decision.decision}`,
      value: decision.organizationName,
      units: null,
      timestamp: decision.updatedAt,
      effectivePeriod: null,
      confidence: 0.8,
      freshness: freshnessFromTimestamp(decision.updatedAt),
      sourceUrl: null,
      metadata: {
        eventType: "recruiting.fitmap.decision",
        decision: decision.decision,
      },
      visibility: "support_team",
      ingestedAt: decision.updatedAt,
      version: 1,
      eventId: `fitmap-decision-${decision.id}`,
      identityKey: signalIdentityKey({
        athleteId: input.athleteId,
        source: "recruiting_fitmap",
        sourceRecordId: decision.id,
        signalType: `recruiting_fitmap.decision.${decision.decision}`,
      }),
    });
  }

  for (const trait of input.valuedTraits ?? []) {
    const trimmed = trait.trim();
    if (trimmed) signals.push(traitSignal(input.athleteId, trimmed, latest));
  }

  return signals;
}

export function recruitingHintsFromFitMapSignals(signals: AthleteSignal[]): {
  targetCount: number;
  valuedTraits: string[];
} {
  const shortlist = signals.find(
    (signal) => signal.signalType === "recruiting_fitmap.shortlist_count",
  );
  const targetCount =
    typeof shortlist?.value === "number" ? shortlist.value : 0;
  const valuedTraits = signals
    .filter((signal) => signal.signalType === "recruiting_fitmap.valued_trait")
    .map((signal) => String(signal.value))
    .filter(Boolean);
  return { targetCount, valuedTraits };
}

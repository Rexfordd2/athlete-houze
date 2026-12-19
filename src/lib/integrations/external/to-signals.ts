import { freshnessFromTimestamp } from "../freshness";
import { signalIdentityKey, type AthleteSignal } from "../signals";
import { externalSourceKey, getExternalProvider } from "./catalog";
import type { ExternalObservation } from "./importers";

/**
 * Outside-app observations become ordinary Athlete Signals, so Graph and
 * Intelligence read them through the same model as Vanta or GameSpeed.
 *
 * - visibility is always athlete_private: the athlete decides later whether to
 *   share anything with a coach. Imports never widen visibility.
 * - confidence is null: these are self-exported or provider-reported values,
 *   not Houze-verified measurements.
 * - identityKey is content-derived, so uploading the same file twice, or a
 *   longer export that repeats old rows, never duplicates a signal.
 */
export function observationsToSignals(input: {
  athleteId: string;
  observations: ExternalObservation[];
  /** Import batch id or sync run id; kept as the signal's event id. */
  eventId: string;
  ingestedAt?: Date;
  now?: Date;
}): AthleteSignal[] {
  const ingestedAt = (input.ingestedAt ?? new Date()).toISOString();
  return input.observations.map((obs) => {
    const source = externalSourceKey(obs.provider);
    const provider = getExternalProvider(obs.provider);
    return {
      athleteId: input.athleteId,
      source,
      sourceRecordId: obs.sourceRecordId,
      category: obs.category,
      signalType: obs.signalType,
      value: obs.value,
      units: obs.units,
      timestamp: obs.occurredAt,
      effectivePeriod: null,
      confidence: null,
      freshness: freshnessFromTimestamp(obs.occurredAt, input.now?.getTime()),
      sourceUrl: null,
      metadata: {
        ...obs.metadata,
        provider: obs.provider,
        providerName: provider?.name ?? obs.provider,
        healthData: provider?.healthData ?? false,
        verifiedByHouze: false,
      },
      visibility: "athlete_private",
      ingestedAt,
      version: 1,
      eventId: input.eventId,
      identityKey: signalIdentityKey({
        athleteId: input.athleteId,
        source,
        sourceRecordId: obs.sourceRecordId,
        signalType: obs.signalType,
      }),
    };
  });
}

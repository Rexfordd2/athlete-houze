import {
  FitMapResearchValidationError,
  researchSourceIdempotencyKey,
  sourceIsStale,
  validateResearchSource,
  valuesConflict,
} from "./provenance";
import { fetchFromRegistry, type FitMapProviderRegistry } from "./providers";
import type { FitMapResearchStore } from "./store.types";
import type {
  FitMapProviderLookup,
  FitMapProviderRecord,
  FitMapQueueKind,
  FitMapResearchFactDraft,
  FitMapResearchProviderId,
  FitMapStaffChangeEventRecord,
  FitMapVerificationQueueRecord,
} from "./types";
import { detectStaffChanges, PROGRAM_INFO_CHANGED_ALERT } from "./coach-tracker";

export interface IngestResearchInput {
  store: FitMapResearchStore;
  programProfileId?: string | null;
  records?: FitMapProviderRecord[];
  providerId?: FitMapResearchProviderId;
  lookup?: FitMapProviderLookup;
  registry?: FitMapProviderRegistry;
  now?: Date;
}

export interface IngestResearchResult {
  ingestedSources: number;
  ingestedFacts: number;
  duplicates: number;
  skippedUnknown: number;
  queueItems: FitMapVerificationQueueRecord[];
  staffEvents: FitMapStaffChangeEventRecord[];
  errors: Array<{ code: string; message: string }>;
}

function isUnknownFactValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string" && (!value.trim() || value.trim().toLowerCase() === "unknown")) {
    return true;
  }
  if (Array.isArray(value) && value.length === 0) return true;
  if (typeof value === "object" && !Array.isArray(value)) {
    const keys = Object.keys(value as object);
    if (keys.length === 0) return true;
    if (
      "unknown" in (value as object) &&
      (value as { unknown?: unknown }).unknown === true
    ) {
      return true;
    }
  }
  return false;
}

function usableFacts(facts: FitMapResearchFactDraft[]): {
  usable: FitMapResearchFactDraft[];
  skippedUnknown: number;
} {
  const usable: FitMapResearchFactDraft[] = [];
  let skippedUnknown = 0;
  for (const fact of facts) {
    if (!fact.factKey.trim() || isUnknownFactValue(fact.factValue)) {
      skippedUnknown += 1;
      continue;
    }
    usable.push(fact);
  }
  return { usable, skippedUnknown };
}

async function enqueue(
  store: FitMapResearchStore,
  result: IngestResearchResult,
  input: {
    programProfileId?: string | null;
    queueKind: FitMapQueueKind;
    title: string;
    detail: string;
    relatedSourceId?: string | null;
    relatedFactId?: string | null;
    relatedEventId?: string | null;
  },
): Promise<void> {
  const item = await store.enqueue(input);
  result.queueItems.push(item);
}

export async function ingestFitMapResearch(
  input: IngestResearchInput,
): Promise<IngestResearchResult> {
  const result: IngestResearchResult = {
    ingestedSources: 0,
    ingestedFacts: 0,
    duplicates: 0,
    skippedUnknown: 0,
    queueItems: [],
    staffEvents: [],
    errors: [],
  };
  const now = input.now ?? new Date();
  const programProfileId = input.programProfileId ?? input.lookup?.programProfileId ?? null;

  let records = input.records ?? [];
  if (input.providerId) {
    const fetched = await fetchFromRegistry(
      input.registry ?? {},
      input.providerId,
      {
        ...input.lookup,
        programProfileId,
      },
      { now },
    );
    if (!fetched.ok) {
      const kind: FitMapQueueKind =
        fetched.code === "unsafe_url"
          ? "unsafe_url"
          : fetched.code === "not_found"
            ? "missing_source"
            : "provider_failure";
      await enqueue(input.store, result, {
        programProfileId,
        queueKind: kind,
        title:
          fetched.code === "missing_api_key"
            ? "College Scorecard API key is missing"
            : fetched.code === "unsafe_url"
              ? "Unsafe source URL rejected"
              : fetched.code === "not_found"
                ? "Provider returned no records"
                : "Research provider failed",
        detail: fetched.message,
      });
      result.errors.push({ code: fetched.code, message: fetched.message });
      return result;
    }
    records = fetched.records;
  }

  if (records.length === 0) {
    await enqueue(input.store, result, {
      programProfileId,
      queueKind: "missing_source",
      title: "No research records to ingest",
      detail: "Ingest received no provider records. Missing values stay unknown.",
    });
    return result;
  }

  const incomingStaff: Array<{
    personIdentity: string;
    role: string;
    positionGroup?: string | null;
    isActive: boolean;
    sourceId?: string | null;
    effectiveOn?: string | null;
  }> = [];
  let sawStaffSnapshot = false;

  for (const record of records) {
    let sourceInput;
    try {
      sourceInput = validateResearchSource(record.source);
    } catch (error) {
      const message =
        error instanceof FitMapResearchValidationError
          ? error.message
          : "Invalid research source.";
      const unsafe = message.toLowerCase().includes("safe http");
      await enqueue(input.store, result, {
        programProfileId,
        queueKind: unsafe ? "unsafe_url" : "missing_source",
        title: unsafe ? "Unsafe source URL rejected" : "Source is incomplete",
        detail: message,
      });
      result.errors.push({
        code: unsafe ? "unsafe_url" : "missing_source",
        message,
      });
      continue;
    }

    const { usable, skippedUnknown } = usableFacts(record.facts);
    result.skippedUnknown += skippedUnknown;
    if (usable.length === 0) {
      await enqueue(input.store, result, {
        programProfileId,
        queueKind: "missing_source",
        title: "Facts were unknown or empty",
        detail:
          "Unknown values were not stored and were not fabricated. Re-check the named source.",
      });
      continue;
    }

    const { source, created } = await input.store.insertSource({
      ...sourceInput,
      programProfileId,
      idempotencyKey: researchSourceIdempotencyKey({
        provider: sourceInput.provider,
        sourceUrl: sourceInput.sourceUrl,
        dataYear: sourceInput.dataYear,
        programProfileId,
      }),
    });
    if (!created) {
      result.duplicates += 1;
      continue;
    }
    result.ingestedSources += 1;

    if (sourceIsStale(source, now)) {
      await enqueue(input.store, result, {
        programProfileId,
        queueKind: "source_stale",
        title: "Stored source is stale",
        detail: `${source.sourceTitle} should be rechecked.`,
        relatedSourceId: source.id,
      });
    }

    for (const fact of usable) {
      const inserted = await input.store.insertFact({
        sourceId: source.id,
        programProfileId,
        factKind: fact.factKind,
        factKey: fact.factKey,
        factValue: fact.factValue,
      });
      if (!inserted.created) {
        result.duplicates += 1;
        continue;
      }
      result.ingestedFacts += 1;

      const siblings = await input.store.listFacts({
        programProfileId,
        factKind: fact.factKind,
        factKey: fact.factKey,
      });
      const conflict = siblings.find(
        (row) =>
          row.id !== inserted.fact.id && valuesConflict(row.factValue, fact.factValue),
      );
      if (conflict) {
        await enqueue(input.store, result, {
          programProfileId,
          queueKind: "conflicting_fact",
          title: "Conflicting sources for the same fact",
          detail: `${fact.factKind}:${fact.factKey} has more than one source-backed value. Both facts were kept.`,
          relatedSourceId: source.id,
          relatedFactId: inserted.fact.id,
        });
      }

      if (fact.factKind === "staff") {
        if (fact.factKey === "current_staff" && Array.isArray(fact.factValue)) {
          sawStaffSnapshot = true;
          for (const row of fact.factValue) {
            if (!row || typeof row !== "object") continue;
            const person = row as {
              personIdentity?: string;
              role?: string;
              positionGroup?: string | null;
              isActive?: boolean;
              effectiveOn?: string | null;
            };
            if (!person.personIdentity?.trim() || !person.role?.trim()) continue;
            incomingStaff.push({
              personIdentity: person.personIdentity,
              role: person.role,
              positionGroup: person.positionGroup ?? null,
              isActive: person.isActive !== false,
              sourceId: source.id,
              effectiveOn: person.effectiveOn ?? source.retrievedAt,
            });
          }
        } else if (fact.factValue && typeof fact.factValue === "object") {
          const person = fact.factValue as {
            personIdentity?: string;
            role?: string;
            positionGroup?: string | null;
            isActive?: boolean;
            effectiveOn?: string | null;
          };
          const identity = person.personIdentity?.trim() || fact.factKey;
          const role = person.role?.trim();
          if (identity && role) {
            incomingStaff.push({
              personIdentity: identity,
              role,
              positionGroup: person.positionGroup ?? null,
              isActive: person.isActive !== false,
              sourceId: source.id,
              effectiveOn: person.effectiveOn ?? source.retrievedAt,
            });
          }
        }
      }
    }
  }

  if (incomingStaff.length > 0 && programProfileId) {
    const known = await input.store.listKnownStaff(programProfileId);
    const changes = detectStaffChanges({
      known,
      incoming: incomingStaff,
      treatAsSnapshot: sawStaffSnapshot,
    });
    for (const change of changes) {
      const event = await input.store.insertStaffChange({
        programProfileId,
        sourceId: change.sourceId,
        changeKind: change.changeKind,
        personIdentity: change.personIdentity,
        role: change.role,
        positionGroup: change.positionGroup,
        effectiveOn: change.effectiveOn,
        alertMessage: PROGRAM_INFO_CHANGED_ALERT,
      });
      result.staffEvents.push(event);
      await enqueue(input.store, result, {
        programProfileId,
        queueKind: "staff_change",
        title: PROGRAM_INFO_CHANGED_ALERT,
        detail: `${change.changeKind}: ${change.personIdentity} (${change.role})`,
        relatedSourceId: change.sourceId,
        relatedEventId: event.id,
      });
    }
  }

  return result;
}

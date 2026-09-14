import { randomUUID } from "node:crypto";
import {
  buildDraftText,
  draftFingerprint,
  shouldAcceptTrigger,
  triggerFamily,
  triggerWhy,
  type DraftTriggerInput,
  type DraftTriggerStatus,
  type DraftTriggerSuggestion,
} from "./draft-triggers";

export interface DraftTriggerStore {
  list(input: { athleteId: string; sessionId: string }): Promise<DraftTriggerSuggestion[]>;
  insert(row: DraftTriggerSuggestion): Promise<DraftTriggerSuggestion>;
  updateStatus(input: {
    id: string;
    athleteId: string;
    status: DraftTriggerStatus;
    draftText?: string;
  }): Promise<DraftTriggerSuggestion | null>;
}

const rows: DraftTriggerSuggestion[] = [];

export function resetMemoryDraftTriggerStoreForTests(): void {
  rows.length = 0;
}

export function createMemoryDraftTriggerStore(): DraftTriggerStore {
  return {
    async list(input) {
      return rows.filter(
        (row) => row.athleteId === input.athleteId && row.sessionId === input.sessionId,
      );
    },
    async insert(row) {
      rows.push(row);
      return row;
    },
    async updateStatus(input) {
      const found = rows.find((row) => row.id === input.id && row.athleteId === input.athleteId);
      if (!found) return null;
      found.status = input.status;
      found.updatedAt = new Date().toISOString();
      if (input.draftText != null) found.draftText = input.draftText;
      if (input.status === "dismissed") found.status = "dismissed";
      if (input.status === "copied") found.status = "copied";
      if (input.status === "superseded") found.status = "superseded";
      return { ...found };
    },
  };
}

export async function suggestDraftTrigger(
  store: DraftTriggerStore,
  input: DraftTriggerInput,
): Promise<DraftTriggerSuggestion | null> {
  const family = triggerFamily(input.triggerType);
  const fingerprint = draftFingerprint({
    athleteId: input.athleteId,
    organizationId: input.organizationId,
    family,
    triggerType: input.triggerType,
  });
  const existing = await store.list({ athleteId: input.athleteId, sessionId: input.sessionId });
  const decision = shouldAcceptTrigger({ existing, fingerprint, now: input.now });
  if (!decision.accept) return null;
  for (const id of decision.supersedeIds) {
    await store.updateStatus({ id, athleteId: input.athleteId, status: "superseded" });
  }
  const built = buildDraftText(input);
  const nowIso = (input.now ?? new Date()).toISOString();
  const suggestion: DraftTriggerSuggestion = {
    id: randomUUID(),
    athleteId: input.athleteId,
    sessionId: input.sessionId,
    organizationId: input.organizationId,
    organizationName: input.organizationName,
    triggerType: input.triggerType,
    triggerFamily: family,
    triggerDate: input.triggerDate,
    fingerprint,
    whyThisDraftExists: `This draft exists because of ${triggerWhy(input.triggerType)}.`,
    supportingClaims: input.verifiedClaims ?? [],
    draftText: built.text,
    claimsLedger: {
      verified: input.verifiedClaims ?? [],
      unverified: input.unverifiedClaims ?? [],
      researchOnly: built.researchOnly,
    },
    status: "suggested",
    researchOnly: built.researchOnly,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  return store.insert(suggestion);
}

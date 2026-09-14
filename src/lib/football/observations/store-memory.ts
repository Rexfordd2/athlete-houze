import { buildProgramObservation } from "./service";
import type { ProgramFootballObservation, UpsertProgramFootballObservationInput } from "./types";
import type { ProgramFootballObservationStore } from "./store.types";

const rows = new Map<string, ProgramFootballObservation>();

function keyOf(row: Pick<ProgramFootballObservation, "programProfileId" | "organizationId" | "season" | "taxonomyKey">): string {
  return `${row.programProfileId ?? ""}::${row.organizationId ?? ""}::${row.season ?? ""}::${row.taxonomyKey}`;
}

export function resetMemoryProgramFootballObservationStoreForTests(): void {
  rows.clear();
}

export function createMemoryProgramFootballObservationStore(): ProgramFootballObservationStore {
  return {
    async listByProgram(input) {
      return [...rows.values()]
        .filter((row) => {
          if (input.programProfileId) return row.programProfileId === input.programProfileId;
          if (input.organizationId) return row.organizationId === input.organizationId;
          return false;
        })
        .map((row) => structuredClone(row));
    },
    async upsert(input: UpsertProgramFootballObservationInput) {
      const next = buildProgramObservation(input);
      rows.set(keyOf(next), next);
      return structuredClone(next);
    },
  };
}

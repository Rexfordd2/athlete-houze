import type { ProgramFootballObservation, UpsertProgramFootballObservationInput } from "./types";

export interface ProgramFootballObservationStore {
  listByProgram(input: {
    organizationId?: string | null;
    programProfileId?: string | null;
  }): Promise<ProgramFootballObservation[]>;
  upsert(input: UpsertProgramFootballObservationInput): Promise<ProgramFootballObservation>;
}

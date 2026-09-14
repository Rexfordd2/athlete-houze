import type { PositionOpportunityEvidence } from "./derive";
import type { RecruitingMomentumEvent } from "../momentum/derive";
import type { OpportunityMomentumStore } from "./store.types";

const opportunity: PositionOpportunityEvidence[] = [];
const momentum: RecruitingMomentumEvent[] = [];

function ownerMatch(
  row: { athleteId: string | null; sessionId: string | null },
  input: { athleteId?: string | null; sessionId?: string | null },
): boolean {
  if (input.athleteId) return row.athleteId === input.athleteId;
  return row.sessionId === input.sessionId;
}

export function resetMemoryOpportunityMomentumStoreForTests(): void {
  opportunity.length = 0;
  momentum.length = 0;
}

export function createMemoryOpportunityMomentumStore(): OpportunityMomentumStore {
  return {
    async listOpportunity(input) {
      return opportunity.filter(
        (row) => ownerMatch(row, input) && row.organizationId === input.organizationId,
      );
    },
    async addOpportunity(row) {
      opportunity.push(row);
      return row;
    },
    async listMomentum(input) {
      return momentum.filter(
        (row) => ownerMatch(row, input) && row.organizationId === input.organizationId,
      );
    },
    async addMomentumEvent(row) {
      momentum.push(row);
      return row;
    },
  };
}

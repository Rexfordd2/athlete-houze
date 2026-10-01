import type { PositionOpportunityEvidence } from "./derive";
import type { RecruitingMomentumEvent } from "../momentum/derive";
import { normalizeOpportunityOwner } from "./ownership";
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
      const owner = normalizeOpportunityOwner(row);
      const stored = { ...row, athleteId: owner.athleteId, sessionId: owner.sessionId };
      opportunity.push(stored);
      return stored;
    },
    async listMomentum(input) {
      return momentum.filter(
        (row) => ownerMatch(row, input) && row.organizationId === input.organizationId,
      );
    },
    async addMomentumEvent(row) {
      const owner = normalizeOpportunityOwner(row);
      const stored = { ...row, athleteId: owner.athleteId, sessionId: owner.sessionId };
      momentum.push(stored);
      return stored;
    },
  };
}

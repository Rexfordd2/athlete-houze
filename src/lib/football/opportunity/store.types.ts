import type { PositionOpportunityEvidence } from "./derive";
import type { RecruitingMomentumEvent } from "../momentum/derive";

export interface OpportunityMomentumStore {
  listOpportunity(input: {
    athleteId?: string | null;
    sessionId?: string | null;
    organizationId: string;
  }): Promise<PositionOpportunityEvidence[]>;
  addOpportunity(row: PositionOpportunityEvidence): Promise<PositionOpportunityEvidence>;
  listMomentum(input: {
    athleteId?: string | null;
    sessionId?: string | null;
    organizationId: string;
  }): Promise<RecruitingMomentumEvent[]>;
  addMomentumEvent(row: RecruitingMomentumEvent): Promise<RecruitingMomentumEvent>;
}

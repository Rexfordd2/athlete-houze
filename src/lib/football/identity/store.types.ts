import type { FootballIdentityOwner, FootballIdentityProfile, SaveFootballIdentityInput } from "./types";

export interface FootballIdentityStore {
  getById(id: string): Promise<FootballIdentityProfile | null>;
  getByOwner(owner: FootballIdentityOwner): Promise<FootballIdentityProfile | null>;
  save(input: SaveFootballIdentityInput & { owner?: FootballIdentityOwner }): Promise<FootballIdentityProfile>;
}

import {
  applyFootballIdentitySave,
  assertFootballIdentityOwner,
  normalizeFootballIdentityOwner,
} from "./service";
import type { FootballIdentityOwner, FootballIdentityProfile, SaveFootballIdentityInput } from "./types";
import type { FootballIdentityStore } from "./store.types";

const profiles = new Map<string, FootballIdentityProfile>();

function ownerKey(owner: FootballIdentityOwner): string {
  if (owner.athleteId) return `athlete:${owner.athleteId}`;
  return `session:${owner.sessionId}`;
}

function clone(profile: FootballIdentityProfile): FootballIdentityProfile {
  return structuredClone(profile);
}

export function resetMemoryFootballIdentityStoreForTests(): void {
  profiles.clear();
}

export function createMemoryFootballIdentityStore(): FootballIdentityStore {
  return {
    async getById(id) {
      const row = [...profiles.values()].find((profile) => profile.id === id);
      return row ? clone(row) : null;
    },
    async getByOwner(owner) {
      const normalized = normalizeFootballIdentityOwner(owner);
      const row = profiles.get(ownerKey(normalized));
      return row ? clone(row) : null;
    },
    async save(input: SaveFootballIdentityInput) {
      const owner = normalizeFootballIdentityOwner(input);
      const existing = profiles.get(ownerKey(owner)) ?? null;
      if (existing) assertFootballIdentityOwner(existing, owner);
      const next = applyFootballIdentitySave(existing, { ...input, ...owner });
      profiles.set(ownerKey(owner), next);
      return clone(next);
    },
  };
}

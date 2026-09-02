import type { BoardProgramIdentity } from "./board-programs";
import { boardProgramKey, normalizeOrganizationId } from "./board-programs";
import { unscopeRecruitingBoardRowId } from "@/lib/recruiting-board/session-db-mapper";

export type CompareCandidateKind = "best25" | "football_shortlist" | "research";

export type CompareCandidate = BoardProgramIdentity & {
  publicKey?: string | null;
  athleticProgramId?: string | null;
  badges: CompareCandidateKind[];
};

function identityKey(candidate: CompareCandidate, sessionId?: string | null): string {
  const athleticProgramId = candidate.athleticProgramId?.trim() || null;
  const org = normalizeOrganizationId(candidate.organizationId);
  const publicKey = candidate.publicKey?.trim() || null;
  const local = sessionId ? unscopeRecruitingBoardRowId(sessionId, candidate.targetId) : candidate.targetId.trim();
  return athleticProgramId || org || publicKey || local;
}

/**
 * Canonical Compare selector: one row per school.
 * Precedence: athletic program id → organization/institution id → public key → local id.
 * Display name is never the sole key when canonical identity exists.
 */
export function collectCompareCandidates(input: {
  boardPrograms?: BoardProgramIdentity[] | null;
  footballSaves?: Array<{ institutionPublicKey: string; officialName?: string }> | null;
  researchSaves?: Array<{ institutionPublicKey: string; officialName?: string }> | null;
  sessionId?: string | null;
}): CompareCandidate[] {
  const merged = new Map<string, CompareCandidate>();

  const upsert = (candidate: CompareCandidate) => {
    const key = identityKey(candidate, input.sessionId);
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, candidate);
      return;
    }
    existing.badges = [...new Set([...existing.badges, ...candidate.badges])];
    if (!existing.organizationId && candidate.organizationId) {
      existing.organizationId = candidate.organizationId;
    }
    if (!existing.publicKey && candidate.publicKey) {
      existing.publicKey = candidate.publicKey;
    }
    if (existing.organizationName === existing.targetId && candidate.organizationName) {
      existing.organizationName = candidate.organizationName;
    }
  };

  for (const program of input.boardPrograms ?? []) {
    upsert({
      ...program,
      publicKey: program.organizationId,
      athleticProgramId: program.organizationId,
      badges: ["best25"],
    });
  }
  for (const row of input.footballSaves ?? []) {
    upsert({
      targetId: row.institutionPublicKey,
      organizationId: row.institutionPublicKey,
      organizationName: row.officialName ?? row.institutionPublicKey,
      publicKey: row.institutionPublicKey,
      badges: ["football_shortlist"],
    });
  }
  for (const row of input.researchSaves ?? []) {
    upsert({
      targetId: row.institutionPublicKey,
      organizationId: row.institutionPublicKey,
      organizationName: row.officialName ?? row.institutionPublicKey,
      publicKey: row.institutionPublicKey,
      badges: ["research"],
    });
  }

  return [...merged.values()];
}

export function compareBadgeLabel(kind: CompareCandidateKind): string {
  if (kind === "best25") return "On Best 25";
  if (kind === "football_shortlist") return "Football shortlist";
  return "Research saved";
}

export function seedCompareSelection(input: {
  existingIds: string[];
  compareLabeledIds: string[];
  candidates: CompareCandidate[];
  max: number;
}): string[] {
  if (input.existingIds.length > 0) return input.existingIds.slice(0, input.max);
  const byTarget = new Set(input.candidates.map((row) => row.targetId));
  const seeded: string[] = [];
  for (const id of input.compareLabeledIds) {
    if (!byTarget.has(id) || seeded.includes(id)) continue;
    seeded.push(id);
    if (seeded.length >= input.max) break;
  }
  return seeded;
}

export { boardProgramKey };

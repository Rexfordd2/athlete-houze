import type { BoardProgramIdentity } from "./board-programs";
import { boardProgramKey, normalizeOrganizationId } from "./board-programs";
import { unscopeRecruitingBoardRowId } from "@/lib/recruiting-board/session-db-mapper";

export type CompareCandidateKind = "best25" | "football_shortlist" | "research";

export type CompareCandidate = BoardProgramIdentity & {
  publicKey?: string | null;
  athleticProgramId?: string | null;
  badges: CompareCandidateKind[];
};

function normalized(value: string | null | undefined): string | null {
  const clean = value?.trim().toLowerCase();
  return clean || null;
}

function institutionAliases(
  candidate: CompareCandidate,
  sessionId?: string | null,
): Set<string> {
  const local = sessionId
    ? unscopeRecruitingBoardRowId(sessionId, candidate.targetId)
    : candidate.targetId.trim();
  const raw = [
    normalizeOrganizationId(candidate.organizationId),
    candidate.publicKey,
    candidate.athleticProgramId,
    local,
  ];
  const aliases = new Set<string>();

  for (const value of raw) {
    const key = normalized(value);
    if (!key) continue;
    aliases.add(key);

    for (const match of key.matchAll(/(?:ipeds|unitid)[-_:]?(\d{4,})/g)) {
      aliases.add(`ipeds-${match[1]}`);
    }
  }
  return aliases;
}

function sameCanonicalCandidate(
  left: CompareCandidate,
  right: CompareCandidate,
  sessionId?: string | null,
): boolean {
  const leftProgram = normalized(left.athleticProgramId);
  const rightProgram = normalized(right.athleticProgramId);

  // Two explicit athletic programs remain distinct unless their program ids match.
  if (leftProgram && rightProgram) {
    return leftProgram === rightProgram;
  }

  const leftAliases = institutionAliases(left, sessionId);
  const rightAliases = institutionAliases(right, sessionId);
  return [...leftAliases].some((alias) => rightAliases.has(alias));
}

function mergeCandidate(existing: CompareCandidate, candidate: CompareCandidate): void {
  existing.badges = [...new Set([...existing.badges, ...candidate.badges])];
  existing.organizationId ||= candidate.organizationId;
  existing.publicKey ||= candidate.publicKey;
  existing.athleticProgramId ||= candidate.athleticProgramId;
  if (existing.organizationName === existing.targetId && candidate.organizationName) {
    existing.organizationName = candidate.organizationName;
  }
}

/**
 * Canonical Compare selector: one row per program/school identity.
 * Exact athletic program ids take precedence. When a save has only an
 * institution key, its canonical aliases (including IPEDS/UNITID) attach its
 * badges to the matching board program. Display name is never a dedupe key.
 */
export function collectCompareCandidates(input: {
  boardPrograms?: BoardProgramIdentity[] | null;
  footballSaves?: Array<{ institutionPublicKey: string; officialName?: string }> | null;
  researchSaves?: Array<{ institutionPublicKey: string; officialName?: string }> | null;
  sessionId?: string | null;
}): CompareCandidate[] {
  const merged: CompareCandidate[] = [];

  const upsert = (candidate: CompareCandidate) => {
    const existing = merged.find((row) =>
      sameCanonicalCandidate(row, candidate, input.sessionId),
    );
    if (!existing) {
      merged.push(candidate);
      return;
    }
    mergeCandidate(existing, candidate);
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

  return merged;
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

/**
 * Link Recruiting Board program records into Recruiting FitMap
 * without duplicating schools.
 */

export interface BoardProgramIdentity {
  targetId: string;
  organizationId: string | null;
  organizationName: string;
}

export function normalizeOrganizationId(value: string | null | undefined): string | null {
  const trimmed = typeof value === "string" ? value.trim() : "";
  return trimmed ? trimmed : null;
}

/** Stable school key: organizationId when present, otherwise the board target id. */
export function boardProgramKey(program: BoardProgramIdentity): string {
  return normalizeOrganizationId(program.organizationId) ?? program.targetId.trim();
}

/**
 * Keep the first selected board target per school.
 * Later duplicates of the same organizationId are dropped.
 */
export function uniqueBoardProgramIds(
  selectedIds: string[],
  programs: BoardProgramIdentity[],
  max = Number.POSITIVE_INFINITY,
): { ids: string[]; truncated: boolean; droppedDuplicateIds: string[] } {
  const byTargetId = new Map(programs.map((program) => [program.targetId, program]));
  const seenSchools = new Set<string>();
  const ids: string[] = [];
  const droppedDuplicateIds: string[] = [];
  const wanted = selectedIds.map((id) => id.trim()).filter(Boolean);

  for (const id of wanted) {
    const program = byTargetId.get(id);
    const key = program ? boardProgramKey(program) : id;
    if (seenSchools.has(key)) {
      droppedDuplicateIds.push(id);
      continue;
    }
    seenSchools.add(key);
    ids.push(id);
    if (ids.length >= max) break;
  }

  return {
    ids,
    truncated: wanted.length > ids.length,
    droppedDuplicateIds,
  };
}

export function findBoardProgramBySchool(
  programs: BoardProgramIdentity[],
  organizationId: string | null | undefined,
): BoardProgramIdentity | null {
  const key = normalizeOrganizationId(organizationId);
  if (!key) return null;
  return programs.find((program) => normalizeOrganizationId(program.organizationId) === key) ?? null;
}

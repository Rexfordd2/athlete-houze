import { RECRUITING_FITMAP_PATH } from "@/lib/athlete-houze/athlete-nav";
import {
  scopeRecruitingBoardRowId,
  unscopeRecruitingBoardRowId,
} from "@/lib/recruiting-board/session-db-mapper";
import { RECRUITING_SESSION_ID_RE } from "@/lib/recruiting-board/session-id";
import type { RecruitingTarget } from "@/lib/recruiting-board/types";

const SCOPED_SESSION_PREFIX_RE = new RegExp(
  `^(${RECRUITING_SESSION_ID_RE.source.slice(1, -1)}):(.*)$`,
  "i",
);

export function decodeFitMapProgramParam(raw: string | null | undefined): string {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (!trimmed) return "";
  try {
    return decodeURIComponent(trimmed);
  } catch {
    return trimmed;
  }
}

export function publicFitMapProgramId(
  programId: string,
  sessionId?: string | null,
): string {
  const decoded = decodeFitMapProgramParam(programId);
  if (!sessionId) return decoded;
  return unscopeRecruitingBoardRowId(sessionId, decoded);
}

/**
 * Program links carry a session-local program id in the path and the session
 * only in the query string. Scoped `${session}:${local}` identities are stripped.
 */
export function fitMapProgramHref(
  programId: string,
  sessionId?: string | null,
  section?: string | null,
): string {
  const local = publicFitMapProgramId(programId, sessionId);
  const params = new URLSearchParams();
  if (sessionId) params.set("session", sessionId);
  if (section) params.set("section", section);
  const query = params.toString();
  const base = `${RECRUITING_FITMAP_PATH}/programs/${encodeURIComponent(local)}`;
  return query ? `${base}?${query}` : base;
}

export function programIdFromFitMapHref(href: string): string {
  try {
    const url = new URL(href, "https://athletehouze.local");
    const parts = url.pathname.split("/").filter(Boolean);
    const programsAt = parts.indexOf("programs");
    return decodeFitMapProgramParam(parts[programsAt + 1] ?? "");
  } catch {
    return "";
  }
}

function otherSessionPrefix(programId: string, sessionId: string): string | null {
  const match = programId.match(SCOPED_SESSION_PREFIX_RE);
  if (!match) return null;
  const prefix = match[1]!.toLowerCase();
  if (prefix !== sessionId.trim().toLowerCase()) return prefix;
  return null;
}

function identityCandidates(
  target: RecruitingTarget,
  sessionId: string | null,
): string[] {
  const ids = [
    target.id,
    target.organizationId,
    unscopeRecruitingBoardRowId(sessionId, target.id),
  ];
  if (sessionId) {
    ids.push(scopeRecruitingBoardRowId(sessionId, unscopeRecruitingBoardRowId(sessionId, target.id)));
    if (target.organizationId) {
      ids.push(scopeRecruitingBoardRowId(sessionId, target.organizationId));
    }
  }
  return [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
}

/**
 * Resolve a generated program-profile param against the authorized session board.
 * Other-session scoped ids existence-hide. Malformed composites fail closed.
 */
export function resolveBoardProgram(input: {
  programId: string | null | undefined;
  sessionId: string | null | undefined;
  targets: readonly RecruitingTarget[] | null | undefined;
}): RecruitingTarget | null {
  const sessionId = typeof input.sessionId === "string" ? input.sessionId.trim() : "";
  const raw = typeof input.programId === "string" ? input.programId.trim() : "";
  if (!raw || !sessionId) return null;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (decoded.includes("%")) {
    try {
      if (decodeURIComponent(decoded) !== decoded) return null;
    } catch {
      return null;
    }
  }
  if (otherSessionPrefix(decoded, sessionId)) return null;

  const wanted = new Set(
    [
      decoded,
      unscopeRecruitingBoardRowId(sessionId, decoded),
      scopeRecruitingBoardRowId(sessionId, unscopeRecruitingBoardRowId(sessionId, decoded)),
    ].filter(Boolean),
  );

  const targets = Array.isArray(input.targets) ? input.targets : [];
  return (
    targets.find((target) =>
      identityCandidates(target, sessionId).some((id) => wanted.has(id)),
    ) ?? null
  );
}

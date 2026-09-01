import { SCHOOL_COMPARISON_MAX } from "@/lib/recruiting-board/school-comparison";
import {
  uniqueBoardProgramIds,
  type BoardProgramIdentity,
} from "./board-programs";
import {
  FITMAP_DIMENSIONS,
  type FitMapDimension,
  type FitMapEvaluationSnapshot,
  type FitMapFactorResult,
  type FitMapFactorStatus,
} from "../engine/types";

export const FITMAP_COMPARE_MAX = SCHOOL_COMPARISON_MAX;

export interface FitMapCompareColumn {
  targetId: string;
  organizationName: string;
  stale: boolean;
  factors: Partial<Record<FitMapDimension, FitMapFactorResult>>;
}

export interface FitMapCompareView {
  columns: FitMapCompareColumn[];
  truncated: boolean;
  hasWinner: false;
}

export function buildFitMapCompareView(
  snapshots: FitMapEvaluationSnapshot[],
  selectedIds: string[],
  now = new Date(),
  programs: BoardProgramIdentity[] = [],
): FitMapCompareView {
  const identities =
    programs.length > 0
      ? programs
      : snapshots
          .filter((row) => row.targetId)
          .map((row) => ({
            targetId: row.targetId as string,
            organizationId: null,
            organizationName: row.organizationName ?? "Unnamed program",
          }));
  const deduped = uniqueBoardProgramIds(selectedIds, identities, FITMAP_COMPARE_MAX);
  const wanted = deduped.ids;
  const byId = new Map(
    snapshots
      .filter((row) => row.targetId)
      .map((row) => [row.targetId as string, row]),
  );
  const columns: FitMapCompareColumn[] = [];
  for (const id of wanted) {
    const snapshot = byId.get(id);
    if (!snapshot) continue;
    const factors: FitMapCompareColumn["factors"] = {};
    for (const dimension of FITMAP_DIMENSIONS) {
      const factor = snapshot.factors.find((row) => row.dimension === dimension);
      if (factor) factors[dimension] = factor;
    }
    columns.push({
      targetId: id,
      organizationName: snapshot.organizationName ?? "Unnamed program",
      stale: new Date(snapshot.staleAt).getTime() <= now.getTime(),
      factors,
    });
  }
  return {
    columns,
    truncated: deduped.truncated || selectedIds.filter(Boolean).length > FITMAP_COMPARE_MAX,
    hasWinner: false,
  };
}

export function compareStatusForDimension(
  columns: FitMapCompareColumn[],
  dimension: FitMapDimension,
): FitMapFactorStatus[] {
  return columns.map((column) => column.factors[dimension]?.status ?? "unknown");
}

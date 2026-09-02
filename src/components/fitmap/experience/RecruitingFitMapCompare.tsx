"use client";

import { useEffect, useMemo, useState } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { FITMAP_DIMENSION_LABELS, FITMAP_FACTOR_STATUS_LABELS } from "@/lib/fitmap/copy";
import { FITMAP_DIMENSIONS } from "@/lib/fitmap/engine";
import { buildFitMapCompareView, FITMAP_COMPARE_MAX } from "@/lib/fitmap/experience/build-compare";
import {
  collectCompareCandidates,
  compareBadgeLabel,
  seedCompareSelection,
} from "@/lib/fitmap/experience/compare-candidates";
import { recordFitMapSafeEventClient } from "@/lib/fitmap/experience/record-event-client";
import { toggleComparisonSelection } from "@/lib/recruiting-board/school-comparison";
import {
  getComparisonSelectionServerSnapshot,
  getComparisonSelectionSnapshot,
  setComparisonSelectionIds,
  subscribeToComparisonSelection,
} from "@/lib/recruiting-board/school-comparison-selection-client";
import { useSyncExternalStore } from "react";
import { RecruitingFitMapShell } from "./RecruitingFitMapShell";
import { useFitMapExperience } from "./useFitMapExperience";

export function RecruitingFitMapCompare() {
  const exp = useFitMapExperience();
  const [saved, setSaved] = useState<
    Array<{ institutionPublicKey: string; officialName?: string; listKind: string }>
  >([]);
  useEffect(() => {
    fetch("/api/college-universe/research-saves", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return { saves: [] };
        return response.json() as Promise<{
          saves: Array<{ institutionPublicKey: string; officialName?: string; listKind: string }>;
        }>;
      })
      .then((body) => setSaved(body.saves ?? []))
      .catch(() => setSaved([]));
  }, []);
  const targets = useMemo(
    () => exp.data?.package?.best25Targets ?? [],
    [exp.data?.package?.best25Targets],
  );
  const sessionId = exp.sessionId ?? "";
  const candidates = useMemo(
    () =>
      collectCompareCandidates({
        boardPrograms: targets.map((target) => ({
          targetId: target.id,
          organizationId: target.organizationId,
          organizationName: target.organizationName,
        })),
        footballSaves: saved.filter((row) => row.listKind === "shortlist"),
        researchSaves: saved.filter((row) => row.listKind === "research"),
        sessionId,
      }),
    [targets, saved, sessionId],
  );
  const storedSelected = useSyncExternalStore(
    (onChange) => subscribeToComparisonSelection(sessionId, onChange),
    () => getComparisonSelectionSnapshot(sessionId, targets),
    getComparisonSelectionServerSnapshot,
  );
  const compareLabeledIds = useMemo(
    () =>
      exp.decisions.filter((row) => row.decision === "compare").map((row) => row.targetId),
    [exp.decisions],
  );
  const selected = seedCompareSelection({
    existingIds: storedSelected,
    compareLabeledIds,
    candidates,
    max: FITMAP_COMPARE_MAX,
  });
  useEffect(() => {
    if (!sessionId || storedSelected.length > 0 || compareLabeledIds.length === 0) return;
    const seeded = seedCompareSelection({
      existingIds: [],
      compareLabeledIds,
      candidates,
      max: FITMAP_COMPARE_MAX,
    });
    if (seeded.length === 0) return;
    setComparisonSelectionIds(sessionId, seeded, targets);
  }, [sessionId, storedSelected.length, compareLabeledIds, candidates, targets]);
  const compare = useMemo(
    () =>
      buildFitMapCompareView(
        exp.evaluations,
        selected,
        new Date(),
        targets.map((target) => ({
          targetId: target.id,
          organizationId: target.organizationId,
          organizationName: target.organizationName,
        })),
      ),
    [exp.evaluations, selected, targets],
  );

  return (
    <RecruitingFitMapShell sessionId={exp.sessionId}>
      <p className="text-sm text-muted">
        Compare up to {FITMAP_COMPARE_MAX} programs at the factor level. There is no
        overall winner.
      </p>
      <GlassPanel className="space-y-2">
        <h2 className="font-display text-lg text-white">Choose programs</h2>
        <ul className="space-y-2">
          {candidates.map((item) => {
            const checked = selected.includes(item.targetId);
            return (
              <li key={item.targetId}>
                <label className="flex min-h-11 items-center gap-2 text-sm text-white">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      const next = toggleComparisonSelection(
                        selected,
                        item.targetId,
                        targets,
                      );
                      if (sessionId) setComparisonSelectionIds(sessionId, next, targets);
                      if (next.length > 1) {
                        recordFitMapSafeEventClient(exp.sessionId, "program_compared");
                      }
                    }}
                  />
                  <span>
                    {item.organizationName}
                    {item.badges.map((badge) => (
                      <span
                        key={badge}
                        className="ml-2 text-[10px] uppercase tracking-wider text-electric"
                      >
                        {compareBadgeLabel(badge)}
                      </span>
                    ))}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </GlassPanel>

      {compare.columns.length === 0 ? (
        <GlassPanel>
          <p className="text-sm text-muted">
            Select one to three shortlist programs. Factor readings stay unknown when
            evidence is missing.
          </p>
        </GlassPanel>
      ) : (
        <>
          <div className="space-y-3 lg:hidden">
            {compare.columns.map((column) => (
              <GlassPanel key={column.targetId}>
                <h3 className="font-display text-lg text-white">{column.organizationName}</h3>
                {column.stale ? (
                  <p className="text-xs text-amber-200">Stale reading — recheck sources.</p>
                ) : null}
                <dl className="mt-3 space-y-2">
                  {FITMAP_DIMENSIONS.map((dimension) => {
                    const factor = column.factors[dimension];
                    return (
                      <div key={dimension}>
                        <dt className="text-xs uppercase tracking-wider text-muted">
                          {FITMAP_DIMENSION_LABELS[dimension]}
                        </dt>
                        <dd className="text-sm text-white">
                          {FITMAP_FACTOR_STATUS_LABELS[factor?.status ?? "unknown"]}
                          {factor ? ` — ${factor.explanation}` : ""}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </GlassPanel>
            ))}
          </div>
          <div className="hidden overflow-x-auto lg:block">
            <table className="min-w-full border-collapse text-left text-sm text-white">
              <caption className="sr-only">
                Factor-level comparison. No overall winner is calculated.
              </caption>
              <thead>
                <tr>
                  <th scope="col" className="border-b border-white/10 p-2">
                    Factor
                  </th>
                  {compare.columns.map((column) => (
                    <th key={column.targetId} scope="col" className="border-b border-white/10 p-2">
                      {column.organizationName}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {FITMAP_DIMENSIONS.map((dimension) => (
                  <tr key={dimension}>
                    <th scope="row" className="border-b border-white/5 p-2 text-muted">
                      {FITMAP_DIMENSION_LABELS[dimension]}
                    </th>
                    {compare.columns.map((column) => {
                      const factor = column.factors[dimension];
                      return (
                        <td key={column.targetId} className="border-b border-white/5 p-2">
                          {FITMAP_FACTOR_STATUS_LABELS[factor?.status ?? "unknown"]}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </RecruitingFitMapShell>
  );
}

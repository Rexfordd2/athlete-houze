"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { cn } from "@/lib/cn";
import { FITMAP_DIMENSION_LABELS, FITMAP_FACTOR_STATUS_LABELS } from "@/lib/fitmap/copy";
import { FITMAP_DIMENSIONS } from "@/lib/fitmap/engine";
import { buildFitMapCompareView, FITMAP_COMPARE_MAX } from "@/lib/fitmap/experience/build-compare";
import {
  collectCompareCandidates,
  compareBadgeLabel,
  seedCompareSelection,
} from "@/lib/fitmap/experience/compare-candidates";
import {
  FITMAP_COLLEGES_PATH,
  FITMAP_SHORTLIST_PATH,
  withFitMapSession,
} from "@/lib/fitmap/experience/paths";
import { recordFitMapSafeEventClient } from "@/lib/fitmap/experience/record-event-client";
import { toggleComparisonSelection } from "@/lib/recruiting-board/school-comparison";
import {
  getComparisonSelectionServerSnapshot,
  getComparisonSelectionSnapshot,
  setComparisonSelectionIds,
  subscribeToComparisonSelection,
} from "@/lib/recruiting-board/school-comparison-selection-client";
import { loadActiveAthleteScope, loadResearchSaves } from "@/lib/college-universe/research-saves-client";
import { RecruitingFitMapShell } from "./RecruitingFitMapShell";
import { useFitMapExperience } from "./useFitMapExperience";

function factorTone(status: string | undefined): string {
  if (status === "aligned" || status === "strong") {
    return "border-emerald-400/30 bg-emerald-400/10 text-emerald-200";
  }
  if (status === "mixed" || status === "partial") {
    return "border-electric/30 bg-electric/10 text-sky-100";
  }
  if (status === "gap" || status === "misaligned") {
    return "border-red-400/25 bg-red-400/10 text-red-200";
  }
  return "border-white/10 bg-white/5 text-white/55";
}

export function RecruitingFitMapCompare() {
  const exp = useFitMapExperience();
  const [saved, setSaved] = useState<
    Array<{ institutionPublicKey: string; officialName?: string; listKind: string }>
  >([]);

  const [savesError, setSavesError] = useState<string | null>(null);
  const [loadingSaves, setLoadingSaves] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const scope = await loadActiveAthleteScope();
      if (cancelled) return;
      if (!scope.ok) {
        setLoadingSaves(false);
        setSaved([]);
        setSavesError(scope.error);
        return;
      }
      const result = await loadResearchSaves(fetch, scope.athleteId);
      if (cancelled) return;
      setLoadingSaves(false);
      if (!result.ok) {
        setSaved([]);
        setSavesError(result.error);
        return;
      }
      setSaved(result.saves);
      setSavesError(null);
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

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
  const selectionTargets = useMemo(
    () => candidates.map((candidate) => ({ id: candidate.targetId })),
    [candidates],
  );
  const [standaloneSelected, setStandaloneSelected] = useState<string[]>([]);
  const storedSelected = useSyncExternalStore(
    (onChange) => subscribeToComparisonSelection(sessionId, onChange),
    () => getComparisonSelectionSnapshot(sessionId, selectionTargets),
    getComparisonSelectionServerSnapshot,
  );
  const compareLabeledIds = useMemo(
    () =>
      exp.decisions.filter((row) => row.decision === "compare").map((row) => row.targetId),
    [exp.decisions],
  );
  const selected = seedCompareSelection({
    existingIds: sessionId ? storedSelected : standaloneSelected,
    compareLabeledIds: sessionId ? compareLabeledIds : [],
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
    setComparisonSelectionIds(sessionId, seeded, selectionTargets);
  }, [sessionId, storedSelected.length, compareLabeledIds, candidates, selectionTargets]);

  const compare = useMemo(
    () =>
      buildFitMapCompareView(
        exp.evaluations,
        selected,
        new Date(),
        candidates.map((candidate) => ({
          targetId: candidate.targetId,
          organizationId: candidate.organizationId,
          organizationName: candidate.organizationName,
        })),
      ),
    [exp.evaluations, selected, candidates],
  );
  const atLimit = selected.length >= FITMAP_COMPARE_MAX;

  return (
    <RecruitingFitMapShell sessionId={exp.sessionId}>
      <div className="space-y-4">
        {savesError ? (
          <div
            className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3"
            role="alert"
          >
            <p className="text-sm text-amber-100">{savesError}</p>
            <p className="mt-1 text-xs text-amber-100/70">
              Saved programs could not be loaded for compare. Nothing was deleted.
            </p>
            <button
              type="button"
              className="mt-3 inline-flex min-h-11 items-center rounded-md border border-amber-300/40 bg-amber-300/10 px-4 font-hud text-xs font-semibold uppercase tracking-wider text-amber-100"
              onClick={() => {
                setLoadingSaves(true);
                setSavesError(null);
                setReloadToken((value) => value + 1);
              }}
            >
              Retry compare
            </button>
          </div>
        ) : null}
        {loadingSaves ? (
          <p className="text-sm text-white/60" role="status">
            Loading programs for compare…
          </p>
        ) : null}
        <section className="rounded-lg border border-white/10 bg-gradient-to-br from-white/[0.05] to-electric/[0.07] p-4 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="font-hud text-xs uppercase tracking-[0.2em] text-electric">
                Side-by-side review
              </p>
              <h2 className="mt-1 font-display text-2xl text-white sm:text-3xl">
                Compare evidence, not hype
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/55">
                Choose up to {FITMAP_COMPARE_MAX} programs. FitMap keeps missing evidence visible
                and never manufactures an overall winner.
              </p>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/20 px-4 py-3">
              <p className="font-display text-2xl text-electric">
                {selected.length}/{FITMAP_COMPARE_MAX}
              </p>
              <p className="font-hud text-[10px] uppercase tracking-[0.14em] text-white/45">
                Programs selected
              </p>
            </div>
          </div>
        </section>

        <GlassPanel className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-lg text-white">Choose programs</h2>
              <p className="mt-1 text-sm text-white/45">
                Candidates are deduplicated across your board, football shortlist, and research
                saves.
              </p>
            </div>
            <Link
              href={withFitMapSession(FITMAP_SHORTLIST_PATH, exp.sessionId)}
              prefetch={false}
              className="text-sm text-electric underline-offset-4 hover:underline"
            >
              Manage shortlist
            </Link>
          </div>

          {candidates.length === 0 ? (
            <div className="rounded-lg border border-dashed border-white/15 px-4 py-8 text-center">
              <p className="font-display text-lg text-white">No programs are ready to compare</p>
              <p className="mx-auto mt-2 max-w-md text-sm text-white/45">
                Save programs from Browse or build a Best 25 board first.
              </p>
              <Link
                href={withFitMapSession(FITMAP_COLLEGES_PATH, exp.sessionId)}
                prefetch={false}
                className="mt-4 inline-flex min-h-11 items-center rounded-lg border border-electric/30 bg-electric/10 px-4 font-hud text-xs uppercase tracking-wider text-electric"
              >
                Explore programs
              </Link>
            </div>
          ) : (
            <fieldset>
              <legend className="sr-only">Programs to compare</legend>
              <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {candidates.map((item) => {
                  const checked = selected.includes(item.targetId);
                  const disabled = !checked && atLimit;
                  return (
                    <li key={item.targetId}>
                      <label
                        className={cn(
                          "flex min-h-[4.5rem] cursor-pointer items-start gap-3 rounded-lg border px-3 py-3 transition",
                          checked
                            ? "border-electric/45 bg-electric/10"
                            : "border-white/10 bg-black/15 hover:border-white/20 hover:bg-white/5",
                          disabled && "cursor-not-allowed opacity-40",
                        )}
                      >
                        <input
                          type="checkbox"
                          className="mt-0.5 h-11 w-11 shrink-0 accent-gold"
                          checked={checked}
                          disabled={disabled}
                          onChange={() => {
                            const next = toggleComparisonSelection(
                              selected,
                              item.targetId,
                              selectionTargets,
                            );
                            if (sessionId) {
                              setComparisonSelectionIds(sessionId, next, selectionTargets);
                            } else {
                              setStandaloneSelected(next);
                            }
                            if (next.length > 1) {
                              recordFitMapSafeEventClient(exp.sessionId, "program_compared");
                            }
                          }}
                        />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-white">
                            {item.organizationName}
                          </span>
                          <span className="mt-1 flex flex-wrap gap-1">
                            {item.badges.map((badge) => (
                              <span
                                key={badge}
                                className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] uppercase tracking-wider text-white/50"
                              >
                                {compareBadgeLabel(badge)}
                              </span>
                            ))}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              {atLimit ? (
                <p className="mt-3 text-xs text-amber-100">
                  Three programs selected. Remove one before adding another.
                </p>
              ) : null}
            </fieldset>
          )}
        </GlassPanel>

        {exp.resourcesLoading && selected.length > 0 ? (
          <div role="status" aria-live="polite">
            <GlassPanel className="py-10 text-center">
              <p className="font-display text-xl text-white">Loading stored evidence</p>
              <p className="mx-auto mt-2 max-w-lg text-sm text-white/50">
                FitMap is joining your board, saved programs, and verified college facts.
              </p>
            </GlassPanel>
          </div>
        ) : compare.columns.length === 0 ? (
          <GlassPanel className="py-10 text-center">
            <p className="font-display text-xl text-white">Select programs to begin</p>
            <p className="mx-auto mt-2 max-w-lg text-sm text-white/50">
              Choose one to three programs above. Unknown factors will stay marked Unknown until
              evidence is available.
            </p>
          </GlassPanel>
        ) : (
          <>
            <div className="space-y-3 lg:hidden">
              {compare.columns.map((column) => (
                <GlassPanel key={column.targetId} className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-display text-lg text-white">{column.organizationName}</h3>
                    {column.stale ? (
                      <span className="shrink-0 rounded-full border border-amber-300/25 bg-amber-300/10 px-2 py-1 text-[10px] uppercase tracking-wider text-amber-100">
                        Recheck
                      </span>
                    ) : null}
                  </div>
                  <dl className="divide-y divide-white/10">
                    {FITMAP_DIMENSIONS.map((dimension) => {
                      const factor = column.factors[dimension];
                      const status = factor?.status ?? "unknown";
                      return (
                        <div key={dimension} className="py-3 first:pt-0 last:pb-0">
                          <dt className="text-xs uppercase tracking-wider text-white/45">
                            {FITMAP_DIMENSION_LABELS[dimension]}
                          </dt>
                          <dd className="mt-1">
                            <span
                              className={cn(
                                "inline-flex rounded-full border px-2 py-1 text-xs",
                                factorTone(status),
                              )}
                            >
                              {FITMAP_FACTOR_STATUS_LABELS[status]}
                            </span>
                            {factor ? (
                              <p className="mt-2 text-sm leading-relaxed text-white/60">
                                {factor.explanation}
                              </p>
                            ) : null}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </GlassPanel>
              ))}
            </div>

            <GlassPanel className="hidden overflow-hidden p-0 lg:block">
              <div className="overflow-x-auto">
                <table className="min-w-full border-collapse text-left text-sm text-white">
                  <caption className="sr-only">
                    Factor-level comparison. No overall winner is calculated.
                  </caption>
                  <thead className="bg-white/[0.045]">
                    <tr>
                      <th
                        scope="col"
                        className="sticky left-0 z-10 min-w-44 border-b border-white/10 bg-graphite p-4 font-hud text-xs uppercase tracking-wider text-white/45"
                      >
                        Evidence factor
                      </th>
                      {compare.columns.map((column) => (
                        <th
                          key={column.targetId}
                          scope="col"
                          className="min-w-56 border-b border-white/10 p-4"
                        >
                          <span className="font-display text-base text-white">
                            {column.organizationName}
                          </span>
                          {column.stale ? (
                            <span className="mt-1 block text-xs font-normal text-amber-100">
                              Stored evidence needs rechecking
                            </span>
                          ) : null}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {FITMAP_DIMENSIONS.map((dimension) => (
                      <tr key={dimension} className="hover:bg-white/[0.025]">
                        <th
                          scope="row"
                          className="sticky left-0 z-10 border-b border-white/[0.07] bg-graphite p-4 font-medium text-white/60"
                        >
                          {FITMAP_DIMENSION_LABELS[dimension]}
                        </th>
                        {compare.columns.map((column) => {
                          const factor = column.factors[dimension];
                          const status = factor?.status ?? "unknown";
                          return (
                            <td
                              key={column.targetId}
                              className="border-b border-white/[0.07] p-4 align-top"
                            >
                              <span
                                className={cn(
                                  "inline-flex rounded-full border px-2 py-1 text-xs",
                                  factorTone(status),
                                )}
                              >
                                {FITMAP_FACTOR_STATUS_LABELS[status]}
                              </span>
                              {factor ? (
                                <p className="mt-2 text-xs leading-relaxed text-white/45">
                                  {factor.explanation}
                                </p>
                              ) : null}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </GlassPanel>
          </>
        )}

        <p className="text-xs leading-relaxed text-white/40">
          FitMap compares stored evidence only. It does not calculate an overall winner or predict
          offers, scholarships, admissions, roster need, or coach interest.
        </p>
      </div>
    </RecruitingFitMapShell>
  );
}

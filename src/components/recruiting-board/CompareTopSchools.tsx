"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  FAMILY_VERIFY_CHECKLIST,
  SCHOOL_COMPARISON_CATEGORY_LABELS,
  SCHOOL_COMPARISON_CATEGORY_ORDER,
  SCHOOL_COMPARISON_DISCLAIMER,
  SCHOOL_COMPARISON_MAX,
  buildSchoolComparison,
  listComparableTargets,
  toggleComparisonSelection,
  type ComparisonCellValue,
  type SchoolComparisonRow,
} from "@/lib/recruiting-board/school-comparison";
import {
  getComparisonSelectionServerSnapshot,
  getComparisonSelectionSnapshot,
  getValidatedComparisonSelection,
  setComparisonSelectionIds,
  subscribeToComparisonSelection,
} from "@/lib/recruiting-board/school-comparison-selection-client";
import type {
  MissingProofItem,
  RecruitingIntakeInput,
  RecruitingTarget,
  TargetStatusMap,
  UrlVerification,
} from "@/lib/recruiting-board/types";
import { cn } from "@/lib/cn";

const VALUE_STYLES: Record<ComparisonCellValue, string> = {
  Confirmed: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
  Possible: "border-sky-500/30 bg-sky-500/10 text-sky-100",
  "Needs checking": "border-amber-500/30 bg-amber-500/10 text-amber-100",
  Warning: "border-red-500/30 bg-red-500/10 text-red-100",
  Unknown: "border-white/15 bg-white/5 text-muted",
};

interface CompareTopSchoolsProps {
  sessionId: string;
  targets: RecruitingTarget[];
  verifications: UrlVerification[];
  targetStatuses: TargetStatusMap;
  missingProof: MissingProofItem[];
  intake?: Partial<RecruitingIntakeInput> | null;
}

function ValueBadge({ value }: { value: ComparisonCellValue }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-sm border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider",
        VALUE_STYLES[value],
      )}
    >
      {value}
    </span>
  );
}

function ComparisonSchoolCard({ row }: { row: SchoolComparisonRow }) {
  return (
    <GlassPanel className="space-y-3">
      <div>
        <p className="font-hud text-xs uppercase tracking-wider text-gold">
          #{row.targetRank}
        </p>
        <h3 className="font-display text-lg text-white">{row.organizationName}</h3>
      </div>
      <dl className="space-y-3">
        {SCHOOL_COMPARISON_CATEGORY_ORDER.map((key) => {
          const cell = row.cells[key];
          return (
            <div key={key} className="border-t border-white/5 pt-3">
              <dt className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs uppercase tracking-wider text-muted">
                  {SCHOOL_COMPARISON_CATEGORY_LABELS[key]}
                </span>
                <ValueBadge value={cell.value} />
              </dt>
              <dd className="mt-1 text-sm text-white/80">{cell.detail}</dd>
            </div>
          );
        })}
      </dl>
    </GlassPanel>
  );
}

export function CompareTopSchools({
  sessionId,
  targets,
  verifications,
  targetStatuses,
  missingProof,
  intake,
}: CompareTopSchoolsProps) {
  const safeTargets = useMemo(
    () => listComparableTargets(targets, targetStatuses),
    [targets, targetStatuses],
  );

  const selectedIds = useSyncExternalStore(
    (onStoreChange) => subscribeToComparisonSelection(sessionId, onStoreChange),
    () => getComparisonSelectionSnapshot(sessionId, safeTargets),
    getComparisonSelectionServerSnapshot,
  );

  useEffect(() => {
    getValidatedComparisonSelection(sessionId, safeTargets, {
      persistCleanup: true,
    });
  }, [sessionId, safeTargets]);

  const [mobileTab, setMobileTab] = useState(0);

  const rows = useMemo(
    () =>
      buildSchoolComparison(selectedIds, targets, {
        verifications,
        targetStatuses,
        missingProof,
        intake,
      }),
    [selectedIds, targets, verifications, targetStatuses, missingProof, intake],
  );

  const activeMobileRow = rows[Math.min(mobileTab, Math.max(rows.length - 1, 0))];

  function handleToggle(targetId: string) {
    const next = toggleComparisonSelection(selectedIds, targetId, safeTargets);
    setComparisonSelectionIds(sessionId, next, safeTargets);
    if (!next.includes(targetId)) {
      setMobileTab(0);
    }
  }

  return (
    <section className="space-y-4 overflow-x-hidden" aria-labelledby="compare-top-schools-heading">
      <div className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Compare
        </p>
        <h2
          id="compare-top-schools-heading"
          className="font-display text-xl text-white md:text-2xl"
        >
          Compare My Top Schools
        </h2>
        <p className="max-w-3xl text-sm text-muted">
          Select up to {SCHOOL_COMPARISON_MAX} safe Best 25 schools. Values come only from
          stored board evidence — unknowns stay unknown.
        </p>
      </div>

      {safeTargets.length === 0 ? (
        <GlassPanel>
          <p className="text-sm text-muted">
            No safe schools are available to compare yet. Clear do-not-use targets or finish
            building your board first.
          </p>
        </GlassPanel>
      ) : (
        <GlassPanel className="space-y-3">
          <p className="text-sm text-white">
            Selected {selectedIds.length} / {SCHOOL_COMPARISON_MAX}
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {safeTargets.slice(0, 12).map((target) => {
              const checked = selectedIds.includes(target.id);
              const disabled = !checked && selectedIds.length >= SCHOOL_COMPARISON_MAX;
              return (
                <label
                  key={target.id}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center gap-2 rounded-sm border px-3 py-2 text-sm",
                    checked
                      ? "border-gold/40 bg-gold/10 text-white"
                      : "border-white/10 bg-white/5 text-white/85",
                    disabled && "cursor-not-allowed opacity-50",
                  )}
                >
                  <input
                    type="checkbox"
                    className="h-11 w-11 shrink-0 accent-gold"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => handleToggle(target.id)}
                  />
                  <span>
                    <span className="font-medium">#{target.targetRank}</span>{" "}
                    {target.organizationName}
                  </span>
                </label>
              );
            })}
          </div>
          {safeTargets.length > 12 ? (
            <p className="text-xs text-muted">
              Showing the first 12 safe schools for selection. Use filters on the board if you
              need a different set.
            </p>
          ) : null}
        </GlassPanel>
      )}

      {rows.length === 0 ? (
        <GlassPanel>
          <p className="text-sm text-muted">
            Choose one to three schools above to open a side-by-side comparison.
          </p>
        </GlassPanel>
      ) : (
        <>
          {/* Mobile: accessible tabs + stacked card */}
          <div className="space-y-3 md:hidden">
            <div
              role="tablist"
              aria-label="Compared schools"
              className="flex flex-wrap gap-2"
            >
              {rows.map((row, index) => (
                <button
                  key={row.targetId}
                  type="button"
                  role="tab"
                  aria-selected={index === Math.min(mobileTab, rows.length - 1)}
                  className={cn(
                    "inline-flex min-h-11 items-center rounded-sm border px-3 text-xs uppercase tracking-wider focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
                    index === Math.min(mobileTab, rows.length - 1)
                      ? "border-gold/40 bg-gold/10 text-gold"
                      : "border-white/10 text-muted",
                  )}
                  onClick={() => setMobileTab(index)}
                >
                  {row.organizationName}
                </button>
              ))}
            </div>
            {activeMobileRow ? (
              <div role="tabpanel">
                <ComparisonSchoolCard row={activeMobileRow} />
              </div>
            ) : null}
          </div>

          {/* Desktop: readable comparison columns */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-white/10">
                  <th className="py-3 pr-4 font-hud text-[10px] uppercase tracking-wider text-muted">
                    Category
                  </th>
                  {rows.map((row) => (
                    <th key={row.targetId} className="px-3 py-3 align-bottom">
                      <p className="font-hud text-[10px] uppercase tracking-wider text-gold">
                        #{row.targetRank}
                      </p>
                      <p className="font-display text-base text-white">
                        {row.organizationName}
                      </p>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SCHOOL_COMPARISON_CATEGORY_ORDER.map((key) => (
                  <tr key={key} className="border-b border-white/5 align-top">
                    <th className="py-3 pr-4 font-hud text-[10px] uppercase tracking-wider text-muted">
                      {SCHOOL_COMPARISON_CATEGORY_LABELS[key]}
                    </th>
                    {rows.map((row) => {
                      const cell = row.cells[key];
                      return (
                        <td key={`${row.targetId}-${key}`} className="px-3 py-3">
                          <div className="space-y-2">
                            <ValueBadge value={cell.value} />
                            <p className="text-xs leading-relaxed text-white/75">
                              {cell.detail}
                            </p>
                          </div>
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

      <GlassPanel className="space-y-3 border border-sky-500/20 bg-sky-500/5">
        <div>
          <p className="font-hud text-xs uppercase tracking-wider text-sky-200">
            Parent guidance
          </p>
          <h3 className="mt-1 font-display text-lg text-white">
            What families should verify
          </h3>
          <p className="mt-1 text-sm text-muted">
            Use official school sources. This list does not replace counseling advice.
          </p>
        </div>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {FAMILY_VERIFY_CHECKLIST.map((item) => (
            <li
              key={item}
              className="rounded-sm border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/85"
            >
              {item}
            </li>
          ))}
        </ul>
      </GlassPanel>

      <p className="max-w-4xl text-xs leading-relaxed text-muted">
        {SCHOOL_COMPARISON_DISCLAIMER}
      </p>
    </section>
  );
}

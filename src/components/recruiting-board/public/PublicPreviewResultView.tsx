"use client";

import { useMemo, useState } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { GlowButton } from "@/components/ui/GlowButton";
import { cn } from "@/lib/cn";
import { isSafeHttpUrl } from "@/lib/recruiting-board/safety-gates";
import type {
  PublicPreviewResult,
  PublicPreviewTarget,
} from "@/lib/recruiting-board/public-preview-match";

type ResultLevelFilter = "all" | string;
type ResultRegionFilter = "all" | "selected" | "other";

function TargetCard({
  target,
}: {
  target: PublicPreviewTarget;
}) {
  const sourceIsSafe = isSafeHttpUrl(target.sourceUrl);

  return (
    <GlassPanel className="flex h-full flex-col space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <p className="font-hud text-[10px] uppercase tracking-[0.2em] text-gold">
            {target.divisionLabel}
          </p>
          <h3 className="font-display text-lg text-white">{target.organizationName}</h3>
          <p className="text-xs text-muted">{target.locationLabel}</p>
        </div>
        <div className="rounded-sm border border-white/15 px-2 py-1 text-right">
          <p className="font-hud text-[10px] uppercase tracking-wider text-gold">
            {target.fitTierLabel}
          </p>
          <p className="text-xs text-white/80">Fit score {target.fitScore}</p>
        </div>
      </div>

      <dl className="grid gap-2 text-sm text-white/85">
        <div>
          <dt className="text-xs uppercase tracking-wider text-muted">Why it may fit</dt>
          <dd>{target.whyItMayFit}</dd>
        </div>
        {target.caution ? (
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">
              Caution
            </dt>
            <dd>{target.caution}</dd>
          </div>
        ) : null}
        <div>
          <dt className="text-xs uppercase tracking-wider text-muted">
            Information needed
          </dt>
          <dd>{target.stillUnknown}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wider text-muted">Contact path</dt>
          <dd>{target.contactPathLabel}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wider text-muted">
            Source / data status
          </dt>
          <dd>
            {target.verificationLabel}. {target.dataStatusLabel}.
          </dd>
        </div>
      </dl>

      <p className="text-sm text-muted">
        Next action: <span className="text-white/90">{target.nextAction}</span>
      </p>

      {sourceIsSafe ? (
        <a
          href={target.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-auto inline-flex min-h-11 items-center text-sm text-gold underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Open official public source
        </a>
      ) : null}
    </GlassPanel>
  );
}

function FilterChipGroup<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium uppercase tracking-wider text-muted">{label}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={value === option.value}
            className={cn(
              "min-h-11 rounded-sm border px-3 py-2.5 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
              value === option.value
                ? "border-gold/40 bg-gold/10 text-gold"
                : "border-white/10 bg-black/20 text-white hover:border-white/20",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function PublicPreviewResultView({
  result,
  onReviseIntake,
  onResetToBoard,
}: {
  result: PublicPreviewResult;
  onReviseIntake?: () => void;
  onResetToBoard?: () => void;
}) {
  const [levelFilter, setLevelFilter] = useState<ResultLevelFilter>("all");
  const [regionFilter, setRegionFilter] = useState<ResultRegionFilter>("all");

  const levelOptions = useMemo(() => {
    const levels = Array.from(
      new Set(result.targets.map((t) => t.divisionLabel).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b));
    return [
      { value: "all" as const, label: "All levels" },
      ...levels.map((level) => ({ value: level, label: level })),
    ];
  }, [result.targets]);

  const filteredTargets = useMemo(() => {
    return result.targets.filter((target) => {
      if (levelFilter !== "all" && target.divisionLabel !== levelFilter) {
        return false;
      }
      if (regionFilter === "selected" && !target.matchedOnState) return false;
      if (regionFilter === "other" && target.matchedOnState) return false;
      return true;
    });
  }, [result.targets, levelFilter, regionFilter]);

  const filtersActive = levelFilter !== "all" || regionFilter !== "all";

  function resetResultFilters() {
    setLevelFilter("all");
    setRegionFilter("all");
  }

  return (
    <div className="space-y-6">
      <GlassPanel className="space-y-2 border border-white/15 p-5">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          {result.dataSourceLabel}
        </p>
        {result.mode === "preview" ? (
          <p className="text-sm text-white/90">{result.summary}</p>
        ) : (
          <p className="text-sm text-white/90">{result.emptyStateMessage}</p>
        )}
        <p className="text-xs text-muted">
          Sources last re-checked {result.catalogCheckedAt}. Athlete Houze does not
          contact any program for you, and no roster spot, reply, or offer is implied.
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          {onReviseIntake ? (
            <GlowButton
              type="button"
              onClick={onReviseIntake}
              className="min-h-11 px-4 py-2 text-xs"
            >
              {result.emptyRecoveryAction ?? "Revise intake answers"}
            </GlowButton>
          ) : null}
          {onResetToBoard ? (
            <button
              type="button"
              onClick={onResetToBoard}
              className="min-h-11 rounded-sm border border-white/20 px-4 py-2 text-sm text-white hover:border-gold/40 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Back to public board
            </button>
          ) : null}
        </div>
      </GlassPanel>

      {result.targets.length > 0 ? (
        <GlassPanel className="space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-white">
              Showing {filteredTargets.length} of {result.targets.length} ranked
              matches
            </p>
            <button
              type="button"
              onClick={resetResultFilters}
              disabled={!filtersActive}
              className={cn(
                "min-h-11 rounded-sm border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
                !filtersActive
                  ? "cursor-not-allowed border-white/5 text-muted"
                  : "border-white/20 text-white hover:border-gold/40 hover:text-gold",
              )}
            >
              Reset filters
            </button>
          </div>
          <FilterChipGroup
            label="Competition level"
            value={levelFilter}
            options={levelOptions}
            onChange={setLevelFilter}
          />
          <FilterChipGroup
            label="Region match"
            value={regionFilter}
            options={[
              { value: "all", label: "All regions" },
              { value: "selected", label: "Your selected regions" },
              { value: "other", label: "Outside selected regions" },
            ]}
            onChange={setRegionFilter}
          />
        </GlassPanel>
      ) : null}

      {result.targets.length > 0 && filteredTargets.length === 0 ? (
        <GlassPanel className="space-y-3 p-5">
          <p className="text-sm text-white/90">
            No ranked matches remain under these result filters. Reset filters to see
            your full ranked set, or revise intake answers to recalculate.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={resetResultFilters}
              className="min-h-11 rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 text-sm text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Reset filters
            </button>
            {onReviseIntake ? (
              <button
                type="button"
                onClick={onReviseIntake}
                className="min-h-11 rounded-sm border border-white/20 px-4 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
              >
                Revise intake answers
              </button>
            ) : null}
          </div>
        </GlassPanel>
      ) : null}

      {filteredTargets.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredTargets.map((target) => (
            <TargetCard key={target.id} target={target} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

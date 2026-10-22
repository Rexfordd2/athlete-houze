"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { CollegeFitShortlist } from "@/components/recruiting-board/CollegeFitShortlist";
import { CompareTopSchools } from "@/components/recruiting-board/CompareTopSchools";
import { NextBestActionBar } from "@/components/recruiting-board/NextBestActionBar";
import { ProofChecklistCompact } from "@/components/recruiting-board/ProofChecklistCompact";
import { DevDemoRecruitingBanner } from "@/components/recruiting-board/DevDemoRecruitingBanner";
import { GuidancePanel } from "@/components/recruiting-board/GuidancePanel";
import { RecruitingBoardNav } from "@/components/recruiting-board/RecruitingBoardNav";
import { SafetyBanner } from "@/components/recruiting-board/SafetyBanner";
import { TargetStatusProgressSummary } from "@/components/recruiting-board/TargetStatusProgressSummary";
import { SchoolPipelineStrip } from "@/components/recruiting-board/SchoolPipelineStrip";
import { buildSchoolPipelineSummary } from "@/lib/recruiting-board/pipeline-stages";
import { TargetCard } from "@/components/recruiting-board/TargetCard";
import { TopVerifySection } from "@/components/recruiting-board/TopVerifySection";
import { SupportTeamReview } from "@/components/recruiting-board/SupportTeamReview";
import { WhatYouShouldDoNext } from "@/components/recruiting-board/WhatYouShouldDoNext";
import { ProgressiveProfilePanel } from "@/components/progressive-profile/ProgressiveProfilePanel";
import { useRecruitingSession } from "@/components/recruiting-board/useRecruitingSession";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { TabbedWorkspace } from "@/components/ui/WorkspaceTabs";
import { buildCollegeFitShortlist } from "@/lib/recruiting-board/college-fit-shortlist";
import {
  buildReadyToActChecklist,
  decideRecruitingNextActionFromClientPackage,
} from "@/lib/recruiting-board/decide-recruiting-next-action";
import {
  collectBoardLevelOptions,
  collectBoardRegionOptions,
  filterBoardTargets,
  sortBoardTargets,
  type BoardSort,
  type VerificationFilter,
} from "@/lib/recruiting-board/target-board";
import { getDefaultTargetStatus } from "@/lib/recruiting-board/target-status";
import { RECRUITING_GUIDANCE } from "@/lib/recruiting-board/recruiting-guidance";
import {
  findNextUnverifiedBoardItem,
  formatNextVerifyLabel,
  recruitingBoardTargetElementId,
  scrollToRecruitingElement,
} from "@/lib/recruiting-board/next-best-action";
import {
  addOpenedSourceId,
  getOpenedSourceIdsServerSnapshot,
  getOpenedSourceIdsSnapshot,
  subscribeToOpenedSourceIds,
} from "@/lib/recruiting-board/opened-sources-client";
import { cn } from "@/lib/cn";
import { userFacingSourceCopy } from "@/lib/recruiting-board/source-mode";

function BoardControls({
  verificationFilter,
  levelFilter,
  regionFilter,
  sort,
  levelOptions,
  regionOptions,
  resultCount,
  totalCount,
  onVerificationFilterChange,
  onLevelFilterChange,
  onRegionFilterChange,
  onSortChange,
  onResetFilters,
}: {
  verificationFilter: VerificationFilter;
  levelFilter: string;
  regionFilter: string;
  sort: BoardSort;
  levelOptions: string[];
  regionOptions: string[];
  resultCount: number;
  totalCount: number;
  onVerificationFilterChange: (value: VerificationFilter) => void;
  onLevelFilterChange: (value: string) => void;
  onRegionFilterChange: (value: string) => void;
  onSortChange: (value: BoardSort) => void;
  onResetFilters: () => void;
}) {
  const verificationOptions: { value: VerificationFilter; label: string }[] = [
    { value: "all", label: "All" },
    { value: "verified", label: "Verified" },
    { value: "unverified", label: "Unverified" },
    { value: "needs_review", label: "Needs review" },
  ];

  const sortOptions: { value: BoardSort; label: string }[] = [
    { value: "rank", label: "Rank" },
    { value: "verification", label: "Verification status" },
    { value: "warnings", label: "Warnings first" },
  ];

  const filtersAreDefault =
    verificationFilter === "all" &&
    levelFilter === "all" &&
    regionFilter === "all" &&
    sort === "rank";

  /*
   * One compact toolbar row directly above the results. Verification stays as
   * chips because it is the filter used most; long option lists become selects
   * so the toolbar cannot push the target list below the fold.
   */
  return (
    <div className="sticky top-16 z-20 -mx-1 space-y-3 rounded-sm border border-white/10 bg-graphite/85 p-3 backdrop-blur-xl">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <FilterChipGroup
          label="Verification"
          value={verificationFilter}
          options={verificationOptions}
          onChange={onVerificationFilterChange}
          inline
        />
        <FilterSelect
          label="Level"
          value={levelFilter}
          options={[
            { value: "all", label: "All levels" },
            ...levelOptions.map((level) => ({ value: level, label: level })),
          ]}
          onChange={onLevelFilterChange}
        />
        <FilterSelect
          label="Region"
          value={regionFilter}
          options={[
            { value: "all", label: "All regions" },
            ...regionOptions.map((region) => ({ value: region, label: region })),
          ]}
          onChange={onRegionFilterChange}
        />
        <FilterSelect
          label="Sort by"
          value={sort}
          options={sortOptions}
          onChange={onSortChange}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-2">
        <p className="text-sm text-white" role="status" aria-live="polite">
          Showing {resultCount} of {totalCount} schools
        </p>
        <button
          type="button"
          onClick={onResetFilters}
          disabled={filtersAreDefault}
          className={cn(
            "min-h-11 rounded-sm border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
            filtersAreDefault
              ? "cursor-not-allowed border-white/5 text-muted"
              : "border-white/20 text-white hover:border-gold/40 hover:text-gold",
          )}
        >
          Reset filters
        </button>
      </div>
    </div>
  );
}

function FilterSelect<T extends string>({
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
    <label className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted">
      <span>{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
        className="min-h-11 rounded-sm border border-white/15 bg-black/40 px-2 py-2 text-sm normal-case tracking-normal text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function FilterChipGroup<T extends string>({
  label,
  value,
  options,
  onChange,
  inline = false,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  inline?: boolean;
}) {
  return (
    <div className={inline ? "flex items-center gap-2" : "space-y-2"}>
      <p className="text-xs font-medium uppercase tracking-wider text-muted">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={value === option.value}
            className={cn(
              "min-h-11 rounded-sm border px-3 py-2 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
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

function BoardContent() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session");
  const { data, loading, error, refresh } = useRecruitingSession(sessionId);

  const [verificationFilter, setVerificationFilter] = useState<VerificationFilter>("all");
  const [levelFilter, setLevelFilter] = useState("all");
  const [regionFilter, setRegionFilter] = useState("all");
  const [sort, setSort] = useState<BoardSort>("rank");
  const openedSourceIds = useSyncExternalStore(
    (onStoreChange) =>
      sessionId ? subscribeToOpenedSourceIds(sessionId, onStoreChange) : () => {},
    () => (sessionId ? getOpenedSourceIdsSnapshot(sessionId) : new Set<string>()),
    getOpenedSourceIdsServerSnapshot,
  );

  const boardItems = useMemo(() => {
    if (!data?.package) return [];
    const verifiedIds = new Set(data.verifications.map((v) => v.targetId));
    return data.package.best25Targets.map((target) => ({
      target,
      verified: verifiedIds.has(target.id),
      sourceOpened: openedSourceIds.has(target.id),
    }));
  }, [data, openedSourceIds]);

  const levelOptions = useMemo(
    () => collectBoardLevelOptions(data?.package?.best25Targets ?? []),
    [data?.package?.best25Targets],
  );

  const regionOptions = useMemo(
    () => collectBoardRegionOptions(data?.package?.best25Targets ?? []),
    [data?.package?.best25Targets],
  );

  const visibleItems = useMemo(() => {
    const filtered = filterBoardTargets(
      boardItems,
      verificationFilter,
      levelFilter,
      regionFilter,
    );
    return sortBoardTargets(filtered, sort);
  }, [boardItems, verificationFilter, levelFilter, regionFilter, sort]);

  const nextVerifyItem = useMemo(
    () => findNextUnverifiedBoardItem(boardItems),
    [boardItems],
  );

  const primaryAction = useMemo(
    () =>
      decideRecruitingNextActionFromClientPackage(sessionId, data, {
        sessionUnavailable: Boolean(sessionId && error && !data),
      }),
    [sessionId, data, error],
  );

  const readyChecklist = useMemo(
    () =>
      buildReadyToActChecklist({
        sessionId,
        status: data?.status,
        package: data?.package ?? null,
        verifications: data?.verifications ?? [],
        verificationProgress: data?.verificationProgress ?? null,
        targetStatuses: data?.targetStatuses ?? null,
        targetStatusProgress: data?.targetStatusProgress ?? null,
      }),
    [sessionId, data],
  );

  const schoolPipeline = useMemo(() => {
    if (!data?.package?.best25Targets) return null;
    return buildSchoolPipelineSummary({
      targets: data.package.best25Targets,
      statuses: data.targetStatuses ?? {},
      hasProofGaps: (data.package.missingProof?.length ?? 0) > 0,
    });
  }, [data]);

  const collegeFitShortlist = useMemo(
    () =>
      buildCollegeFitShortlist({
        targets: data?.package?.best25Targets,
        verifications: data?.verifications,
        targetStatuses: data?.targetStatuses,
        sourceMode: data?.sourceMode,
      }),
    [data?.package?.best25Targets, data?.verifications, data?.targetStatuses, data?.sourceMode],
  );

  const showPrimaryAction = Boolean(!sessionId || data || error);

  if (!sessionId) {
    return (
      <div className="space-y-6">
        {showPrimaryAction && (
          <WhatYouShouldDoNext action={primaryAction} readyChecklist={readyChecklist} />
        )}
        <GlassPanel>
          <p className="text-sm text-muted">
            Start on the{" "}
            <Link href="/dashboard/recruiting-board" className="text-gold underline">
              setup page
            </Link>{" "}
            to build your board first.
          </p>
        </GlassPanel>
      </div>
    );
  }

  if (loading && !data) {
    return <p className="text-sm text-muted">Loading your board...</p>;
  }

  // Load failure with no cached package — keep one next action (no dead end).
  if (error && !data) {
    return (
      <div className="space-y-6">
        {showPrimaryAction && (
          <WhatYouShouldDoNext action={primaryAction} readyChecklist={readyChecklist} />
        )}
        <GlassPanel className="space-y-2">
          <p className="text-sm text-red-300">{error}</p>
          <p className="text-sm text-muted">
            Return to the{" "}
            <Link href="/dashboard/recruiting-board" className="text-gold underline">
              setup page
            </Link>{" "}
            to resume or start a new board. Your session stays durable when storage is configured.
          </p>
        </GlassPanel>
      </div>
    );
  }

  const durableBoardSurface =
    Boolean(data?.package) &&
    (data?.state === "ready" ||
      data?.state === "empty" ||
      data?.state === "degraded" ||
      data?.status === "completed" ||
      data?.status === "completed_empty");

  if (!data || !durableBoardSurface) {
    const failedWithoutBoard = data?.status === "failed";
    return (
      <div className="space-y-6">
        {showPrimaryAction && (
          <WhatYouShouldDoNext action={primaryAction} readyChecklist={readyChecklist} />
        )}
        {error ? (
          <GlassPanel>
            <p className="text-sm text-amber-200">
              Could not refresh just now ({error}). Showing the last loaded build status.
            </p>
          </GlassPanel>
        ) : null}
        <GlassPanel>
          <p className="text-sm text-muted">
            {failedWithoutBoard ? (
              <>
                {data.failure?.userMessage ?? "Your board build did not finish."}{" "}
                {data.failure && !data.failure.retryable ? (
                  <Link
                    href="/football"
                    className="text-gold underline"
                  >
                    Open public preview
                  </Link>
                ) : (
                  <Link
                    href={`/dashboard/recruiting-board?session=${encodeURIComponent(sessionId)}`}
                    className="text-gold underline"
                  >
                    Retry from setup
                  </Link>
                )}
                .
              </>
            ) : (
              <>
                Your board is still building.{" "}
                <Link
                  href={`/dashboard/recruiting-board?session=${encodeURIComponent(sessionId)}`}
                  className="text-gold underline"
                >
                  Check progress
                </Link>
                .
              </>
            )}
          </p>
        </GlassPanel>
      </div>
    );
  }

  // durableBoardSurface already required a package; narrow for TypeScript.
  const boardPackage = data.package;
  if (!boardPackage) {
    return null;
  }

  const { verificationProgress } = data;
  const unverifiedCount = boardItems.filter((item) => !item.verified).length;

  const outreachStatuses = new Set([
    "draft_ready",
    "contacted_manually",
    "follow_up_needed",
  ]);
  const outreachEntry = Object.entries(data.targetStatuses ?? {}).find(([, row]) =>
    outreachStatuses.has(row.status),
  );
  const outreachSelection = {
    selected: Boolean(outreachEntry),
    schoolId: outreachEntry?.[0] ?? null,
  };

  function handleSourceOpened(targetId: string) {
    if (!sessionId) return;
    addOpenedSourceId(sessionId, targetId);
  }

  function handleVerifyNextSource() {
    if (!nextVerifyItem) return;
    scrollToRecruitingElement(recruitingBoardTargetElementId(nextVerifyItem.target.id));
  }

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-display text-2xl text-white md:text-3xl">Best 25 Board</h1>
        <p className="max-w-3xl text-sm text-muted">
          Your Best 25 board is a starting point. Work through it one school at a time.
          {data.sourceMode
            ? ` Source: ${userFacingSourceCopy(data.sourceMode)}. Board order is stored on this session.`
            : ""}
        </p>
        {boardPackage.pathwaySummary?.eligibilityNote ? (
          <p
            className="max-w-3xl text-sm text-muted"
            data-testid="recommendation-eligibility-note"
          >
            {boardPackage.pathwaySummary.eligibilityNote}
          </p>
        ) : null}
      </header>

      {data.isDevDemo ? <DevDemoRecruitingBanner /> : null}
      {data.boardKind === "claim_limited" ? (
        <p className="text-sm text-muted" role="status">
          This is a limited claim-authorized board from the public college
          registry. No private athlete profile was created.
        </p>
      ) : null}

      {showPrimaryAction && (
        <WhatYouShouldDoNext action={primaryAction} readyChecklist={readyChecklist} />
      )}

      {error ? (
        <GlassPanel>
          <p className="text-sm text-amber-200">
            Could not refresh just now ({error}). Showing your last loaded board.
          </p>
        </GlassPanel>
      ) : null}

      {/*
        Verification state is the gate on draft copy, so it stays visible as a
        one-line strip rather than a full panel above the results.
      */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <span className="text-muted">
          Sources confirmed{" "}
          <span className="text-white">
            {verificationProgress.verified} / {verificationProgress.total}
          </span>
        </span>
        <span className="text-muted">Links opened {openedSourceIds.size}</span>
        {verificationProgress.allVerified ? (
          <span className="text-emerald-300">Drafts unlocked</span>
        ) : (
          <span className="text-amber-200">
            Confirm each source before copying drafts
          </span>
        )}
      </div>

      <BoardControls
        verificationFilter={verificationFilter}
        levelFilter={levelFilter}
        regionFilter={regionFilter}
        sort={sort}
        levelOptions={levelOptions}
        regionOptions={regionOptions}
        resultCount={visibleItems.length}
        totalCount={boardItems.length}
        onVerificationFilterChange={setVerificationFilter}
        onLevelFilterChange={setLevelFilter}
        onRegionFilterChange={setRegionFilter}
        onSortChange={setSort}
        onResetFilters={() => {
          setVerificationFilter("all");
          setLevelFilter("all");
          setRegionFilter("all");
          setSort("rank");
        }}
      />

      {visibleItems.length === 0 ? (
        <GlassPanel className="space-y-3">
          <p className="text-sm text-muted">
            No schools match these filters. Try another filter or reset to see your full board.
          </p>
          <button
            type="button"
            onClick={() => {
              setVerificationFilter("all");
              setLevelFilter("all");
              setRegionFilter("all");
              setSort("rank");
            }}
            className="min-h-11 rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 text-sm text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Reset filters
          </button>
        </GlassPanel>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleItems.map(({ target, verified, sourceOpened }) => (
            <TargetCard
              key={target.id}
              target={target}
              sessionId={sessionId}
              verified={verified}
              sourceOpened={sourceOpened}
              workflowStatus={
                data.targetStatuses[target.id]?.status ?? getDefaultTargetStatus(target)
              }
              onSourceOpened={() => handleSourceOpened(target.id)}
              onVerified={() => void refresh()}
              onStatusUpdated={() => void refresh()}
            />
          ))}
        </div>
      )}

      {/*
        Everything that summarizes or reviews the board lives below the results
        in tabs. Only the active tab is built, so this costs nothing until it
        is opened, and no summary is duplicated above the targets.
      */}
      <TabbedWorkspace
        label="Board detail views"
        idPrefix="board"
        tabs={[
          { id: "verify", label: "Verify queue", badge: unverifiedCount || null },
          {
            id: "shortlist",
            label: "Shortlist",
            badge: collegeFitShortlist.length || null,
          },
          { id: "compare", label: "Compare" },
          { id: "review", label: "Family review" },
          {
            id: "proof",
            label: "Proof",
            badge: boardPackage.missingProof.length || null,
          },
          { id: "progress", label: "Progress" },
        ]}
      >
        {(activeId) =>
          activeId === "verify" ? (
            <TopVerifySection
              boardItems={boardItems}
              sessionId={sessionId}
              onSourceOpened={handleSourceOpened}
              onVerified={() => void refresh()}
            />
          ) : activeId === "shortlist" ? (
            <CollegeFitShortlist items={collegeFitShortlist} />
          ) : activeId === "compare" ? (
            <CompareTopSchools
              sessionId={sessionId}
              targets={boardPackage.best25Targets}
              verifications={data.verifications}
              targetStatuses={data.targetStatuses}
              missingProof={boardPackage.missingProof}
            />
          ) : activeId === "review" ? (
            <SupportTeamReview
              sessionId={sessionId}
              status={data.status}
              pkg={boardPackage}
              verifications={data.verifications}
              verificationProgress={data.verificationProgress}
              targetStatuses={data.targetStatuses}
              targetStatusProgress={data.targetStatusProgress}
            />
          ) : activeId === "proof" ? (
            <div className="space-y-4">
              {boardPackage.missingProof.length > 0 ? (
                <ProofChecklistCompact
                  items={boardPackage.missingProof}
                  planHref={`/dashboard/recruiting-board/plan?session=${encodeURIComponent(sessionId)}`}
                />
              ) : (
                <p className="text-sm text-muted">
                  No outstanding proof requirements on this board.
                </p>
              )}
              <ProgressiveProfilePanel
                sessionId={sessionId}
                hasShortlist={(boardPackage.best25Targets?.length ?? 0) > 0}
                missingFilmProof={boardPackage.missingProof.some((item) =>
                  /film/i.test(item.proofItem),
                )}
                proofGapNextAction={primaryAction.actionKey === "proof_gap"}
                schoolSelectedForOutreach={outreachSelection.selected}
                selectedSchoolId={outreachSelection.schoolId}
              />
            </div>
          ) : (
            <div className="space-y-4">
              <TargetStatusProgressSummary progress={data.targetStatusProgress} />
              {schoolPipeline ? <SchoolPipelineStrip pipeline={schoolPipeline} /> : null}
            </div>
          )
        }
      </TabbedWorkspace>

      <GuidancePanel>{RECRUITING_GUIDANCE.board}</GuidancePanel>

      <NextBestActionBar
        hint={
          nextVerifyItem
            ? `#${nextVerifyItem.target.targetRank} ${formatNextVerifyLabel(nextVerifyItem.target)}`
            : undefined
        }
        actionLabel="Verify next source"
        onAction={handleVerifyNextSource}
        hidden={!nextVerifyItem}
      />
    </div>
  );
}

export function RecruitingBoardPage() {
  return (
    <div className="overflow-x-hidden space-y-6">
      <SafetyBanner />
      <RecruitingBoardNav />
      <Suspense fallback={<p className="text-sm text-muted">Loading...</p>}>
        <BoardContent />
      </Suspense>
    </div>
  );
}

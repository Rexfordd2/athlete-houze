"use client";

import { Suspense, useMemo, useState } from "react";
import { FootballGamePlanResultView } from "@/components/football/FootballGamePlanResultView";
import { useFootballGamePlan } from "@/components/football/useFootballGamePlan";
import { RecruitingIntakeForm } from "@/components/recruiting-board/RecruitingIntakeForm";
import { ManualBetaOnboardingCta } from "@/components/recruiting-board/public/ManualBetaOnboardingCta";
import { PublicPreviewResultView } from "@/components/recruiting-board/public/PublicPreviewResultView";
import { ProductChrome } from "@/components/athlete-houze/ProductChrome";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { GlowButton } from "@/components/ui/GlowButton";
import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import { useSessionAthlete } from "@/hooks/useSessionAthlete";
import { cn } from "@/lib/cn";
import { RECRUITING_BOARD_START_PATH } from "@/lib/athlete-houze/athlete-nav";
import { isSafeHttpUrl } from "@/lib/recruiting-board/safety-gates";
import type { PublicPreviewResult } from "@/lib/recruiting-board/public-preview-match";
import {
  PUBLIC_BOARD_COPY,
  PUBLIC_BOARD_DATA_LABEL,
  PUBLIC_BOARD_PREVIEW_DISTINCTION,
  PRIVATE_BOARD_CTA_LABEL,
  PUBLIC_BOARD_FOOTBALL_TYPE_OPTIONS,
  PUBLIC_BOARD_LEVEL_OPTIONS,
  PUBLIC_BOARD_UNKNOWN_LABEL,
  PUBLIC_BOARD_VERIFICATION_OPTIONS,
  buildPublicBoardCards,
  filtersAreDefault,
  resetPublicBoardFilters,
  type PublicBoardFilters,
  type PublicBoardFootballTypeFilter,
  type PublicBoardLevelFilter,
  type PublicBoardOpportunityCard,
  type PublicBoardVerificationFilter,
} from "@/lib/recruiting-board/public-board-view";

type Phase = "explore" | "intake" | "result";

function initialPhaseFromSession(hasSessionMatch: boolean): Phase {
  return hasSessionMatch ? "result" : "explore";
}

/** Cards rendered before the "show more" control — the catalog is large. */
const INITIAL_CARD_COUNT = 24;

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
      <p className="text-xs font-medium uppercase tracking-wider text-muted">
        {label}
      </p>
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label={label}
      >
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

function PublicOpportunityCard({
  card,
}: {
  card: PublicBoardOpportunityCard;
}) {
  const sourceIsSafe = Boolean(card.sourceUrl && isSafeHttpUrl(card.sourceUrl));

  return (
    <GlassPanel className="flex h-full flex-col space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-hud text-[10px] uppercase tracking-[0.2em] text-gold">
            {card.dataLabel}
          </p>
          <h3 className="mt-1 font-display text-lg text-white">
            {card.organizationName}
          </h3>
          {card.divisionLabel || card.locationLabel ? (
            <p className="mt-1 text-xs text-muted">
              {[card.divisionLabel, card.locationLabel].filter(Boolean).join(" · ")}
            </p>
          ) : null}
        </div>
        <span className="rounded-sm border border-white/15 px-2 py-1 text-[10px] uppercase tracking-wider text-white/80">
          {card.verificationLabel}
        </span>
      </div>

      <dl className="grid gap-2 text-sm text-white/85">
        <div>
          <dt className="text-xs uppercase tracking-wider text-muted">Level</dt>
          <dd>{card.levelLabel}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wider text-muted">
            Football type
          </dt>
          <dd>{card.footballTypeLabel}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wider text-muted">
            Why it may fit
          </dt>
          <dd>{card.fitSummary}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wider text-muted">
            Contact path
          </dt>
          <dd>{card.contactPathLabel}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wider text-muted">
            Confidence
          </dt>
          <dd>{card.confidenceLabel}</dd>
        </div>
        {card.warnings ? (
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">
              Before you reach out
            </dt>
            <dd>{card.warnings}</dd>
          </div>
        ) : null}
        {card.unknownFields.length > 0 ? (
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">
              {PUBLIC_BOARD_UNKNOWN_LABEL}
            </dt>
            <dd>{card.unknownFields.join(", ")}</dd>
          </div>
        ) : null}
      </dl>

      <p className="text-sm text-muted">
        Next action: <span className="text-white/90">{card.nextAction}</span>
      </p>

      {sourceIsSafe && card.sourceUrl ? (
        <a
          href={card.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-auto inline-flex min-h-11 items-center text-sm text-gold underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Open official public source
        </a>
      ) : (
        <p className="mt-auto text-sm text-muted">
          Official source URL: {PUBLIC_BOARD_UNKNOWN_LABEL}
        </p>
      )}
    </GlassPanel>
  );
}

/**
 * This page is a public research preview, not the athlete's board. The
 * private board is personalized to the Athlete Graph and lives behind sign-in;
 * the dashboard route authenticates a signed-out visitor and opens the board
 * for a signed-in athlete, so one link serves both.
 */
function PublicPreviewDistinction() {
  return (
    <GlassPanel
      className="flex flex-col gap-3 border border-electric/30 p-4 sm:flex-row sm:items-center sm:justify-between"
      data-public-recruiting-preview="true"
    >
      <p className="max-w-2xl text-sm leading-relaxed text-white/90">
        {PUBLIC_BOARD_PREVIEW_DISTINCTION}
      </p>
      <PrefetchSafeLink
        href={RECRUITING_BOARD_START_PATH}
        prefetch={false}
        data-private-board-cta="true"
        className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-sm bg-gradient-to-r from-gold to-gold-dark px-5 py-2.5 font-hud text-xs uppercase tracking-wider text-carbon transition hover:shadow-[0_0_24px_rgba(201,169,98,0.4)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
      >
        {PRIVATE_BOARD_CTA_LABEL}
      </PrefetchSafeLink>
    </GlassPanel>
  );
}

function PublicOpportunityExplorer({
  onStartIntake,
  buildsUnavailableMessage,
  privateSavingEnabled,
}: {
  onStartIntake: () => void;
  buildsUnavailableMessage: string | null;
  privateSavingEnabled: boolean;
}) {
  const [filters, setFilters] = useState<PublicBoardFilters>(() =>
    resetPublicBoardFilters(),
  );
  const [visibleCount, setVisibleCount] = useState(INITIAL_CARD_COUNT);

  const cards = useMemo(() => buildPublicBoardCards(filters), [filters]);
  const isDefault = filtersAreDefault(filters);
  const visibleCards = cards.slice(0, visibleCount);

  function updateFilters(next: (prev: PublicBoardFilters) => PublicBoardFilters) {
    setFilters(next);
    setVisibleCount(INITIAL_CARD_COUNT);
  }

  function handleReset() {
    setFilters(resetPublicBoardFilters());
    setVisibleCount(INITIAL_CARD_COUNT);
  }

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          Athlete Houze · Public research preview
        </p>
        <h1 className="font-display text-3xl text-white md:text-4xl">
          {PUBLIC_BOARD_COPY.title}
        </h1>
        <p className="max-w-3xl text-base leading-relaxed text-muted md:text-lg">
          {PUBLIC_BOARD_COPY.subtitle}
        </p>
        <p className="max-w-3xl text-sm leading-relaxed text-white/85">
          {PUBLIC_BOARD_COPY.whatItDoes}
        </p>
        <p className="max-w-3xl text-xs text-muted">
          {PUBLIC_BOARD_COPY.disclaimer}
        </p>
      </header>

      {buildsUnavailableMessage ? (
        <GlassPanel className="space-y-2 border border-amber-500/30 p-4">
          <p className="font-hud text-xs uppercase tracking-wider text-amber-200">
            Personalized preview unavailable
          </p>
          <p className="text-sm text-white/90">{buildsUnavailableMessage}</p>
          <button
            type="button"
            onClick={onStartIntake}
            className="min-h-11 rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 text-sm text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Retry progressive intake
          </button>
        </GlassPanel>
      ) : null}

      <GlassPanel className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-white">
            Showing {visibleCards.length} of {cards.length}{" "}
            {PUBLIC_BOARD_DATA_LABEL.toLowerCase()} opportunities
          </p>
          <button
            type="button"
            onClick={handleReset}
            disabled={isDefault}
            className={cn(
              "min-h-11 rounded-sm border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
              isDefault
                ? "cursor-not-allowed border-white/5 text-muted"
                : "border-white/20 text-white hover:border-gold/40 hover:text-gold",
            )}
          >
            Reset filters
          </button>
        </div>

        <FilterChipGroup
          label="Level"
          value={filters.level}
          options={PUBLIC_BOARD_LEVEL_OPTIONS}
          onChange={(level: PublicBoardLevelFilter) =>
            updateFilters((prev) => ({ ...prev, level }))
          }
        />
        <FilterChipGroup
          label="Football type"
          value={filters.footballType}
          options={PUBLIC_BOARD_FOOTBALL_TYPE_OPTIONS}
          onChange={(footballType: PublicBoardFootballTypeFilter) =>
            updateFilters((prev) => ({ ...prev, footballType }))
          }
        />
        <FilterChipGroup
          label="Verification"
          value={filters.verification}
          options={PUBLIC_BOARD_VERIFICATION_OPTIONS}
          onChange={(verification: PublicBoardVerificationFilter) =>
            updateFilters((prev) => ({ ...prev, verification }))
          }
        />
      </GlassPanel>

      {cards.length === 0 ? (
        <GlassPanel className="space-y-3 p-5">
          <p className="text-sm text-muted">
            No public-source opportunities match these filters. Reset filters to
            see the full catalog, or continue with a personalized intake.
          </p>
          <button
            type="button"
            onClick={handleReset}
            className="min-h-11 rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 text-sm text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Reset filters
          </button>
        </GlassPanel>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visibleCards.map((card) => (
              <PublicOpportunityCard key={card.id} card={card} />
            ))}
          </div>
          {visibleCards.length < cards.length ? (
            <button
              type="button"
              onClick={() => setVisibleCount((n) => n + INITIAL_CARD_COUNT)}
              className="min-h-11 w-full rounded-sm border border-white/20 px-4 py-2 text-sm text-white hover:border-gold/40 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Show more opportunities ({cards.length - visibleCards.length} remaining)
            </button>
          ) : null}
        </>
      )}

      <GlassPanel className="space-y-4 p-5">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Progressive next step
        </p>
        <h2 className="font-display text-xl text-white">
          Get a personalized preview
        </h2>
        <p className="max-w-2xl text-sm text-muted">
          Answer a short progressive intake and we will match your levels, states,
          and football type against the same re-checked public registry — with fit
          notes, what is still unknown, and a clear manual next action.
        </p>
        <div className="flex flex-wrap gap-3">
          <GlowButton
            type="button"
            variant="ghost"
            onClick={onStartIntake}
            className="min-h-12 px-5 py-3 text-sm"
          >
            Start progressive intake
          </GlowButton>
        </div>
        <p className="text-xs text-muted">{PUBLIC_BOARD_COPY.noOutreach}</p>
        <p className="text-xs text-muted">{PUBLIC_BOARD_COPY.sessionOnly}</p>
      </GlassPanel>

      <ManualBetaOnboardingCta
        context="public-board"
        privateSavingEnabled={privateSavingEnabled}
      />
    </div>
  );
}

/**
 * Session-only notice. While private athlete saving is gated off there is no
 * account-linked board to offer, so this must not promise one.
 */
function SessionOnlyNotice({ onBackToPublic }: { onBackToPublic?: () => void }) {
  return (
    <GlassPanel className="space-y-3 border border-white/15 p-5">
      <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
        Session-only preview
      </p>
      <p className="text-sm text-white/90">{PUBLIC_BOARD_COPY.sessionOnly}</p>
      <p className="text-sm text-muted">{PUBLIC_BOARD_COPY.savingUnavailable}</p>
      <p className="text-sm text-muted">{PUBLIC_BOARD_COPY.noOutreach}</p>
      {onBackToPublic ? (
        <button
          type="button"
          onClick={onBackToPublic}
          className="inline-flex min-h-11 items-center rounded-sm border border-white/15 px-4 py-2 text-sm text-muted hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Back to public board
        </button>
      ) : null}
    </GlassPanel>
  );
}

function PublicRecruitingBoardContent({
  privateSavingEnabled,
}: {
  privateSavingEnabled: boolean;
}) {
  const { snapshot, commitIntake, resetSession } = useSessionAthlete();
  const sessionMatch = snapshot.matching;
  const [phase, setPhase] = useState<Phase>(() =>
    initialPhaseFromSession(Boolean(sessionMatch)),
  );
  const [publicPreview, setPublicPreview] = useState<PublicPreviewResult | null>(
    () => sessionMatch,
  );
  const [buildsUnavailableMessage, setBuildsUnavailableMessage] = useState<
    string | null
  >(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  /**
   * Optional engine session only when private saving is legally enabled.
   * Public beta conversion never depends on an external engine session id.
   */
  const [legacySessionId, setLegacySessionId] = useState<string | null>(null);

  // Keep Board cards aligned with the shared Command Center snapshot.
  const activePreview = publicPreview ?? sessionMatch;

  const { data: legacyPlan, loading: legacyLoading, error: legacyError } =
    useFootballGamePlan(
      privateSavingEnabled && phase === "result" && !activePreview
        ? legacySessionId
        : null,
    );

  function startIntake() {
    setPhase("intake");
    setPublicPreview(null);
    setBuildsUnavailableMessage(null);
    setPreviewError(null);
    setPreviewLoading(false);
    setLegacySessionId(null);
  }

  function backToExplore() {
    setPhase("explore");
    setPublicPreview(null);
    setPreviewError(null);
    setPreviewLoading(false);
    setLegacySessionId(null);
  }

  function resetAll() {
    setBuildsUnavailableMessage(null);
    resetSession();
    backToExplore();
  }

  /**
   * Deterministic session-only preview. Nothing is persisted to databases or
   * durable browser storage. The shared in-memory session athlete snapshot is
   * updated so Command Center surfaces stay in sync; a refresh clears both.
   */
  async function submitPublicPreview(payload: unknown) {
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const res = await fetch("/api/recruiting-board/public-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          json?.error ??
            "Could not build your preview right now. Browse the public board or request manual beta onboarding.",
        );
      }
      const result = (await res.json()) as PublicPreviewResult;
      // One shared snapshot for Board + Command Center (in-memory only).
      commitIntake(payload as Record<string, unknown>, { matching: result });
      setPublicPreview(result);
      setPhase("result");
      setBuildsUnavailableMessage(null);
      setPreviewError(null);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Could not build your preview right now.";
      setPreviewError(message);
      if (/unavailable|disabled|not configured|503|403|Too many|404/i.test(message)) {
        setBuildsUnavailableMessage(
          message.trim() || PUBLIC_BOARD_COPY.buildsUnavailable,
        );
        setPhase("explore");
      }
      throw err instanceof Error ? err : new Error(message);
    } finally {
      setPreviewLoading(false);
    }
  }

  function handleBuildError(message: string) {
    if (/unavailable|disabled|not configured|503|403|Too many|404/i.test(message)) {
      setBuildsUnavailableMessage(
        message.trim() || PUBLIC_BOARD_COPY.buildsUnavailable,
      );
      setPhase("explore");
    }
  }

  /** Only used if private saving is ever legally enabled — not the public beta path. */
  function handleBuilt(nextSessionId: string) {
    if (!privateSavingEnabled) return;
    setLegacySessionId(nextSessionId);
    setPhase("result");
    setBuildsUnavailableMessage(null);
  }

  return (
    <ProductChrome>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-24 sm:px-6">
        <PublicPreviewDistinction />

        {phase === "explore" ? (
          <PublicOpportunityExplorer
            onStartIntake={startIntake}
            buildsUnavailableMessage={buildsUnavailableMessage}
            privateSavingEnabled={privateSavingEnabled}
          />
        ) : null}

        {phase === "intake" ? (
          <div className="mx-auto max-w-3xl space-y-6">
            <div className="space-y-2">
              <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
                Progressive intake
              </p>
              <h1 className="font-display text-3xl text-white">
                Build your recruiting preview
              </h1>
              <p className="text-sm text-muted">
                Public recruiting info only. You will see fit notes, missing
                information, and next actions after this short wizard.
              </p>
              <p className="text-sm text-muted">{PUBLIC_BOARD_COPY.sessionOnly}</p>
            </div>
            <button
              type="button"
              onClick={backToExplore}
              className="min-h-11 text-sm text-muted underline-offset-2 hover:text-gold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Back to public opportunities
            </button>
            <RecruitingIntakeForm
              onBuilt={handleBuilt}
              submitLabel="Build recruiting preview"
              submittingLabel="Building your preview…"
              onBuildError={handleBuildError}
              onSubmitOverride={submitPublicPreview}
            />
            <SessionOnlyNotice onBackToPublic={backToExplore} />
            <ManualBetaOnboardingCta
              context="intake"
              privateSavingEnabled={privateSavingEnabled}
            />
          </div>
        ) : null}

        {phase === "result" ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
                  Personalized preview
                </p>
                <h1 className="font-display text-3xl text-white">
                  Your recruiting results
                </h1>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={startIntake}
                  className="min-h-11 rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 text-sm text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                >
                  Revise intake answers
                </button>
                <button
                  type="button"
                  onClick={resetAll}
                  className="min-h-11 rounded-sm border border-white/20 px-4 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                >
                  Reset to public board
                </button>
              </div>
            </div>

            {previewLoading && !activePreview ? (
              <GlassPanel className="animate-pulse space-y-3 p-6" aria-busy="true">
                <div className="h-6 w-48 rounded-sm bg-white/10" />
                <div className="h-4 w-full max-w-md rounded-sm bg-white/5" />
                <p className="text-sm text-muted">Loading your recruiting preview…</p>
              </GlassPanel>
            ) : null}

            {previewError && !activePreview ? (
              <GlassPanel className="space-y-3 border border-red-500/30 p-5">
                <p className="font-hud text-xs uppercase tracking-wider text-red-200">
                  Could not load preview
                </p>
                <p className="text-sm text-white/90">{previewError}</p>
                <div className="flex flex-wrap gap-3">
                  <GlowButton
                    type="button"
                    onClick={startIntake}
                    className="px-4 py-2 text-xs"
                  >
                    Retry progressive intake
                  </GlowButton>
                  <button
                    type="button"
                    onClick={backToExplore}
                    className="min-h-11 rounded-sm border border-white/20 px-4 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                  >
                    Browse public opportunities
                  </button>
                </div>
              </GlassPanel>
            ) : null}

            {activePreview ? (
              <PublicPreviewResultView
                result={activePreview}
                onReviseIntake={startIntake}
                onResetToBoard={resetAll}
              />
            ) : null}

            {privateSavingEnabled && legacyLoading && !legacyPlan && !activePreview ? (
              <GlassPanel className="animate-pulse space-y-3 p-6" aria-busy="true">
                <div className="h-6 w-48 rounded-sm bg-white/10" />
                <div className="h-4 w-full max-w-md rounded-sm bg-white/5" />
                <p className="text-sm text-muted">Loading your recruiting preview…</p>
              </GlassPanel>
            ) : null}

            {privateSavingEnabled && legacyError && !activePreview ? (
              <GlassPanel className="space-y-3 border border-red-500/30 p-5">
                <p className="font-hud text-xs uppercase tracking-wider text-red-200">
                  Could not load preview
                </p>
                <p className="text-sm text-white/90">{legacyError}</p>
                <div className="flex flex-wrap gap-3">
                  <GlowButton
                    type="button"
                    onClick={startIntake}
                    className="px-4 py-2 text-xs"
                  >
                    Retry progressive intake
                  </GlowButton>
                  <button
                    type="button"
                    onClick={backToExplore}
                    className="min-h-11 rounded-sm border border-white/20 px-4 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                  >
                    Browse public opportunities
                  </button>
                </div>
              </GlassPanel>
            ) : null}

            {privateSavingEnabled && legacyPlan && !activePreview ? (
              <FootballGamePlanResultView
                plan={legacyPlan}
                allowSaveBoard={privateSavingEnabled}
              />
            ) : null}

            <GlassPanel className="space-y-2 p-4">
              <p className="text-sm text-muted">
                These results are a public research preview. Your private
                Recruiting Board, Athlete Graph, and weekly next step live in
                your athlete workspace.
              </p>
              <div className="flex flex-wrap gap-4">
                <a
                  href="/founding-athlete"
                  className="inline-flex min-h-11 items-center text-sm text-white underline-offset-2 hover:text-gold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                >
                  Explore the Founding Athlete Pilot
                </a>
              </div>
            </GlassPanel>

            <SessionOnlyNotice onBackToPublic={backToExplore} />
            <ManualBetaOnboardingCta
              context="result"
              privateSavingEnabled={privateSavingEnabled}
            />
          </div>
        ) : null}
      </div>
    </ProductChrome>
  );
}

export function PublicRecruitingBoardPage({
  privateSavingEnabled,
}: {
  /** Resolved server-side from the legal-document gate — never inferred on the client. */
  privateSavingEnabled: boolean;
}) {
  return (
    <Suspense
      fallback={
        <ProductChrome>
          <div className="mx-auto max-w-3xl px-4 py-24 text-sm text-muted">
            Loading Recruiting Board…
          </div>
        </ProductChrome>
      }
    >
      <PublicRecruitingBoardContent privateSavingEnabled={privateSavingEnabled} />
    </Suspense>
  );
}

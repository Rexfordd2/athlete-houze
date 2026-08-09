"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { FootballGamePlanResultView } from "@/components/football/FootballGamePlanResultView";
import { useFootballGamePlan } from "@/components/football/useFootballGamePlan";
import { RecruitingIntakeForm } from "@/components/recruiting-board/RecruitingIntakeForm";
import { ProductChrome } from "@/components/athlete-houze/ProductChrome";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { GlowButton } from "@/components/ui/GlowButton";
import { cn } from "@/lib/cn";
import {
  RECRUITING_BOARD_START_PATH,
  buildRecruitingBoardAliasTarget,
} from "@/lib/athlete-houze/athlete-nav";
import { isSafeHttpUrl } from "@/lib/recruiting-board/safety-gates";
import {
  PUBLIC_BOARD_COPY,
  PUBLIC_BOARD_DATA_LABEL,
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
import {
  readAnonymousFootballSessionId,
  writeAnonymousFootballSessionId,
} from "@/lib/football-lead-magnet/anonymous-store";

type Phase = "explore" | "intake" | "result";

function subscribeAnonymousSession(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => onStoreChange();
  window.addEventListener("storage", handler);
  return () => window.removeEventListener("storage", handler);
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

function PublicOpportunityExplorer({
  onStartIntake,
  buildsUnavailableMessage,
}: {
  onStartIntake: () => void;
  buildsUnavailableMessage: string | null;
}) {
  const [filters, setFilters] = useState<PublicBoardFilters>(() =>
    resetPublicBoardFilters(),
  );

  const cards = useMemo(() => buildPublicBoardCards(filters), [filters]);
  const isDefault = filtersAreDefault(filters);

  function handleReset() {
    setFilters(resetPublicBoardFilters());
  }

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          Athlete Houze · Private beta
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
            Personalized build unavailable
          </p>
          <p className="text-sm text-white/90">{buildsUnavailableMessage}</p>
        </GlassPanel>
      ) : null}

      <GlassPanel className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-white">
            Showing {cards.length} {PUBLIC_BOARD_DATA_LABEL.toLowerCase()}{" "}
            opportunities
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
            setFilters((prev) => ({ ...prev, level }))
          }
        />
        <FilterChipGroup
          label="Football type"
          value={filters.footballType}
          options={PUBLIC_BOARD_FOOTBALL_TYPE_OPTIONS}
          onChange={(footballType: PublicBoardFootballTypeFilter) =>
            setFilters((prev) => ({ ...prev, footballType }))
          }
        />
        <FilterChipGroup
          label="Verification"
          value={filters.verification}
          options={PUBLIC_BOARD_VERIFICATION_OPTIONS}
          onChange={(verification: PublicBoardVerificationFilter) =>
            setFilters((prev) => ({ ...prev, verification }))
          }
        />
      </GlassPanel>

      {cards.length === 0 ? (
        <GlassPanel className="space-y-3 p-5">
          <p className="text-sm text-muted">
            No public-source opportunities match these filters. Reset filters to
            see the full catalog, or continue with a personalized intake when
            builds are available.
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
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {cards.map((card) => (
            <PublicOpportunityCard key={card.id} card={card} />
          ))}
        </div>
      )}

      <GlassPanel className="space-y-4 p-5">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Progressive next step
        </p>
        <h2 className="font-display text-xl text-white">
          Get a personalized engine preview
        </h2>
        <p className="max-w-2xl text-sm text-muted">
          Answer a short progressive intake. When the recruiting engine is
          available, you will see fit explanations, missing information, and a
          clear next action — still draft-only, still human-controlled.
        </p>
        <div className="flex flex-wrap gap-3">
          <GlowButton
            type="button"
            onClick={onStartIntake}
            className="min-h-12 px-5 py-3 text-sm"
          >
            Start progressive intake
          </GlowButton>
          <Link
            href="/sign-in"
            className="inline-flex min-h-12 items-center rounded-sm border border-white/20 px-5 py-3 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Sign in for durable board
          </Link>
        </div>
        <p className="text-xs text-muted">{PUBLIC_BOARD_COPY.noOutreach}</p>
        <p className="text-xs text-muted">{PUBLIC_BOARD_COPY.manualBeta}</p>
      </GlassPanel>
    </div>
  );
}

function ManualBetaPathway({
  sessionId,
  onBackToPublic,
}: {
  sessionId: string | null;
  onBackToPublic?: () => void;
}) {
  const durableHref = sessionId
    ? buildRecruitingBoardAliasTarget({ session: sessionId })
    : RECRUITING_BOARD_START_PATH;

  return (
    <GlassPanel className="space-y-3 border border-gold/25 bg-gold/5 p-5">
      <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
        Manual beta pathway
      </p>
      <p className="text-sm text-white/90">
        Athlete Houze never contacts coaches for you. Continue with a durable
        board after sign-in, or keep using this public preview.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link
          href="/sign-in"
          className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 text-sm text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Sign in to continue
        </Link>
        <Link
          href={durableHref}
          className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Open durable Recruiting Board
        </Link>
        {onBackToPublic ? (
          <button
            type="button"
            onClick={onBackToPublic}
            className="inline-flex min-h-11 items-center rounded-sm border border-white/15 px-4 py-2 text-sm text-muted hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Back to public board
          </button>
        ) : null}
      </div>
    </GlassPanel>
  );
}

function PublicRecruitingBoardContent() {
  const searchParams = useSearchParams();
  const querySession = searchParams.get("session");
  const anonSessionId = useSyncExternalStore(
    subscribeAnonymousSession,
    readAnonymousFootballSessionId,
    () => null,
  );
  const [forceIntake, setForceIntake] = useState(false);
  const [forceExplore, setForceExplore] = useState(false);
  const [builtSessionId, setBuiltSessionId] = useState<string | null>(null);
  const [buildsUnavailableMessage, setBuildsUnavailableMessage] = useState<
    string | null
  >(null);

  const sessionId =
    forceExplore || forceIntake
      ? null
      : querySession || builtSessionId || anonSessionId;

  const phase: Phase = forceExplore
    ? "explore"
    : forceIntake
      ? "intake"
      : sessionId
        ? "result"
        : "explore";

  const { data, loading, error } = useFootballGamePlan(
    phase === "result" ? sessionId : null,
  );

  useEffect(() => {
    if (querySession) {
      writeAnonymousFootballSessionId(querySession);
    }
  }, [querySession]);

  function startIntake() {
    setForceExplore(false);
    setForceIntake(true);
    setBuildsUnavailableMessage(null);
  }

  function backToExplore() {
    setForceIntake(false);
    setForceExplore(true);
    setBuiltSessionId(null);
  }

  function handleBuilt(nextSessionId: string) {
    writeAnonymousFootballSessionId(nextSessionId);
    setBuiltSessionId(nextSessionId);
    setForceIntake(false);
    setForceExplore(false);
    setBuildsUnavailableMessage(null);
  }

  function handleBuildError(message: string) {
    if (/unavailable|disabled|not configured|503|403|Too many/i.test(message)) {
      setBuildsUnavailableMessage(
        message.trim() || PUBLIC_BOARD_COPY.buildsUnavailable,
      );
      setForceIntake(false);
      setForceExplore(true);
    }
  }

  return (
    <ProductChrome>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-24 sm:px-6">
        {phase === "explore" ? (
          <PublicOpportunityExplorer
            onStartIntake={startIntake}
            buildsUnavailableMessage={buildsUnavailableMessage}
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
            />
            <ManualBetaPathway
              sessionId={null}
              onBackToPublic={backToExplore}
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
              <button
                type="button"
                onClick={backToExplore}
                className="min-h-11 rounded-sm border border-white/20 px-4 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
              >
                Back to public board
              </button>
            </div>

            {loading && !data ? (
              <GlassPanel className="animate-pulse space-y-3 p-6" aria-busy="true">
                <div className="h-6 w-48 rounded-sm bg-white/10" />
                <div className="h-4 w-full max-w-md rounded-sm bg-white/5" />
                <p className="text-sm text-muted">Loading your recruiting preview…</p>
              </GlassPanel>
            ) : null}

            {error ? (
              <GlassPanel className="space-y-3 border border-red-500/30 p-5">
                <p className="font-hud text-xs uppercase tracking-wider text-red-200">
                  Could not load preview
                </p>
                <p className="text-sm text-white/90">{error}</p>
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

            {data ? <FootballGamePlanResultView plan={data} /> : null}
            <ManualBetaPathway
              sessionId={sessionId}
              onBackToPublic={backToExplore}
            />
          </div>
        ) : null}
      </div>
    </ProductChrome>
  );
}

export function PublicRecruitingBoardPage() {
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
      <PublicRecruitingBoardContent />
    </Suspense>
  );
}

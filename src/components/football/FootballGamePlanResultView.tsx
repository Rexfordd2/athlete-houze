"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { FootballSchoolCard } from "@/components/football/FootballSchoolCard";
import { FootballSaveBoardPanel } from "@/components/football/FootballSaveBoardPanel";
import { FootballResultSectionBoundary } from "@/components/football/FootballResultSectionBoundary";
import { ProgressiveProfilePanel } from "@/components/progressive-profile/ProgressiveProfilePanel";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { GlowButton } from "@/components/ui/GlowButton";
import { trackFootballEvent } from "@/lib/football-lead-magnet/analytics";
import type { FootballContactReadiness, FootballGamePlanResult } from "@/lib/football-lead-magnet/types";
import { cn } from "@/lib/cn";

const READINESS_STYLES: Record<FootballContactReadiness, string> = {
  "Ready to Contact": "border-emerald-500/35 bg-emerald-500/10 text-emerald-50",
  "Contact Carefully": "border-amber-500/35 bg-amber-500/10 text-amber-50",
  "Build First": "border-white/20 bg-white/5 text-white/80",
};

const DIRECTORY_LEVELS = [
  "college_fbs",
  "college_fcs",
  "college_d2",
  "college_d3",
  "naia",
  "juco",
  "cccaa",
] as const;

const DIRECTORY_LEVEL_LABELS: Record<string, string> = {
  college_fbs: "NCAA Division I FBS",
  college_fcs: "NCAA Division I FCS",
  college_d2: "NCAA Division II",
  college_d3: "NCAA Division III",
  naia: "NAIA",
  juco: "NJCAA",
  cccaa: "3C2A / CCCAA",
};

function footballDirectoryHref(
  plan: FootballGamePlanResult,
  preservePreferences: boolean,
): string {
  const params = new URLSearchParams();
  params.set("session", plan.sessionId);
  params.set("scope", "football");
  params.set("page", "1");

  if (preservePreferences) {
    const states = Array.from(
      new Set(
        plan.directoryPreferences.states
          .map((state) => state.trim().toUpperCase())
          .filter((state) => /^[A-Z]{2}$/.test(state)),
      ),
    );
    const levels = Array.from(
      new Set(
        plan.directoryPreferences.desiredLevels.filter((level) =>
          DIRECTORY_LEVELS.includes(level as (typeof DIRECTORY_LEVELS)[number]),
        ),
      ),
    );
    if (states.length > 0) params.set("states", states.join(","));
    // "Open to all" selects every supported level; omitting the level filter
    // keeps review-pending programs visible in the searchable directory.
    if (levels.length > 0 && levels.length < DIRECTORY_LEVELS.length) {
      params.set("levels", levels.join(","));
    }
  }

  return `/dashboard/recruiting-fitmap/colleges?${params.toString()}`;
}

function preferenceSummary(plan: FootballGamePlanResult): string {
  const states =
    plan.directoryPreferences.states.length > 0
      ? plan.directoryPreferences.states.join(", ")
      : "All states";
  const selectedLevels = plan.directoryPreferences.desiredLevels
    .map((level) => DIRECTORY_LEVEL_LABELS[level])
    .filter(Boolean);
  const levels =
    selectedLevels.length === 0 || selectedLevels.length >= DIRECTORY_LEVELS.length
      ? "All college levels"
      : selectedLevels.join(", ");
  return `${states} · ${levels}`;
}

interface FootballGamePlanResultViewProps {
  plan: FootballGamePlanResult;
  /**
   * Resolved server-side from the private-saving / legal-document gate.
   * When false the save funnel is not rendered at all — no age attestation, no
   * Privacy/Terms checkboxes, no placeholder document versions, no promise that
   * an account will preserve this board.
   */
  allowSaveBoard?: boolean;
  /** Clears the resumed session so a new intake cannot fall back to an older URL board. */
  onStartNewIntake?: () => void;
}

export function FootballGamePlanResultView({
  plan,
  allowSaveBoard = true,
  onStartNewIntake,
}: FootballGamePlanResultViewProps) {
  const viewedRef = useRef(false);
  const [firstActionDone, setFirstActionDone] = useState(false);
  const [firstSchoolNoted, setFirstSchoolNoted] = useState(false);
  const matchingDirectoryHref = footballDirectoryHref(plan, true);
  const fullDirectoryHref = footballDirectoryHref(plan, false);

  useEffect(() => {
    if (viewedRef.current) return;
    if (plan.mode === "building") return;
    viewedRef.current = true;
    trackFootballEvent("result_viewed", {
      readiness: plan.readiness,
      stageId: plan.recruitingStage.stageId,
      mode: plan.mode,
      previewCount: plan.targetPreview.length,
      youthPath: plan.youthPath,
    });
  }, [plan]);

  return (
    <div className="space-y-8">
      <GlassPanel
        className={cn("space-y-4 border p-5", READINESS_STYLES[plan.readiness])}
      >
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          Your free football recruiting game plan
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-2xl text-white md:text-3xl">
            {plan.readiness}
          </h2>
          <span className="rounded-sm border border-white/20 px-2 py-1 text-xs uppercase tracking-wider">
            {plan.recruitingStage.label}
          </span>
        </div>
        <p className="max-w-3xl text-sm leading-relaxed text-white/90">
          {plan.recruitingStage.summary}
        </p>
        <p className="max-w-3xl text-sm leading-relaxed text-white/85">
          {plan.readinessExplanation}
        </p>
      </GlassPanel>

      {plan.mode === "building" ? (
        <GlassPanel className="space-y-2 p-5" aria-busy="true">
          <p className="font-hud text-xs uppercase tracking-wider text-gold">Building</p>
          <p className="text-white">
            Building from the public-source matcher — no fictional schools while you wait.
          </p>
          <p className="text-sm text-muted">Stage: {plan.stage}</p>
        </GlassPanel>
      ) : null}

      {plan.emptyStateMessage ? (
        <GlassPanel className="space-y-2 border border-white/15 p-5">
          <p className="font-hud text-xs uppercase tracking-wider text-gold">
            {plan.mode === "engine_failed" ? "Engine unavailable" : "No safe matches yet"}
          </p>
          <p className="text-sm text-white/90">{plan.emptyStateMessage}</p>
          {plan.engineError ? (
            <p className="text-sm text-red-300">{plan.engineError}</p>
          ) : null}
        </GlassPanel>
      ) : null}

      <section className="grid gap-4 md:grid-cols-2">
        <GlassPanel className="space-y-3 p-4">
          <p className="font-hud text-xs uppercase tracking-wider text-gold">
            Strongest known proof
          </p>
          {plan.strongestProof?.present ? (
            <>
              <h3 className="font-display text-lg text-white">
                {plan.strongestProof.label}
              </h3>
              <p className="text-sm text-muted">{plan.strongestProof.note}</p>
            </>
          ) : (
            <p className="text-sm text-muted">
              No strong public proof on file yet. Add film or a public profile to
              improve readiness.
            </p>
          )}
        </GlassPanel>

        <GlassPanel className="space-y-3 p-4">
          <p className="font-hud text-xs uppercase tracking-wider text-gold">Proof gaps</p>
          {plan.proofGaps.length > 0 ? (
            <ul className="space-y-2 text-sm text-white/90">
              {plan.proofGaps.map((gap) => (
                <li key={gap.id}>
                  <span className="text-white">{gap.label}</span>
                  <span className="block text-muted">{gap.note}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">No major proof gaps flagged right now.</p>
          )}
        </GlassPanel>
      </section>

      <section className="space-y-3">
        <div>
          <p className="font-hud text-xs uppercase tracking-wider text-gold">
            Three immediate actions
          </p>
          <h3 className="mt-1 font-display text-xl text-white">Do these next</h3>
        </div>
        <ol className="grid gap-3 md:grid-cols-3">
          {plan.immediateActions.map((action, index) => (
            <GlassPanel key={action.id} className="space-y-2 p-4">
              <p className="font-hud text-xs text-gold">
                {index + 1}. {action.effort}
              </p>
              <h4 className="font-display text-lg text-white">{action.title}</h4>
              <p className="text-sm text-muted">{action.detail}</p>
              <GlowButton
                type="button"
                className="mt-2 px-3 py-2 text-xs"
                onClick={() => {
                  if (!firstActionDone) {
                    setFirstActionDone(true);
                    trackFootballEvent("first_action_completed", {
                      readiness: plan.readiness,
                      moduleId: action.id,
                    });
                  }
                }}
              >
                Mark started
              </GlowButton>
            </GlassPanel>
          ))}
        </ol>
      </section>

      <GlassPanel className="space-y-4 border border-electric/25 bg-electric/[0.06] p-5">
        <div className="space-y-1">
          <p className="font-hud text-xs uppercase tracking-[0.2em] text-electric">
            Continue your college search
          </p>
          <h3 className="font-display text-xl text-white">
            Your Best 25 is the starting point
          </h3>
          <p className="text-sm leading-relaxed text-white/75">
            These recommendations used {preferenceSummary(plan)}. Open the directory to
            see saved football programs matching those filters, or clear the filters
            to browse the stored program universe. Coverage is the saved directory, not
            a claim that every football program exists here.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href={matchingDirectoryHref}
            className="inline-flex min-h-11 items-center rounded-sm border border-electric/40 bg-electric/15 px-4 font-hud text-xs font-semibold uppercase tracking-wider text-electric focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric/70"
          >
            {plan.accountLinked
              ? "Explore all matching programs"
              : "Sign in to explore all matching programs"}
          </Link>
          <Link
            href={fullDirectoryHref}
            className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 text-sm text-white hover:border-gold/40 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Browse the saved football directory
          </Link>
          {onStartNewIntake ? (
            <button
              type="button"
              onClick={onStartNewIntake}
              className="min-h-11 rounded-sm border border-white/20 px-4 text-sm text-white hover:border-gold/40 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Start over with new preferences
            </button>
          ) : null}
        </div>
      </GlassPanel>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="font-hud text-xs uppercase tracking-wider text-gold">
              Personalized Best 25
            </p>
            <h3 className="mt-1 font-display text-xl text-white">
              {plan.inspectableTargets?.length || plan.targetPreview.length} recommended programs
            </h3>
            <p className="mt-1 max-w-2xl text-sm text-muted">
              Selected from the current football-program universe using your intake
              preferences. The directory remains searchable beyond this recommendation set;
              no private numbers or bulk outreach lists are exposed.
            </p>
          </div>
        </div>

        {(plan.inspectableTargets ?? plan.targetPreview).length > 0 ? (
          <div className="grid gap-4 lg:grid-cols-3">
            {(plan.inspectableTargets ?? plan.targetPreview).map((card, index) => (
              <div key={card.targetId} className="space-y-2">
                <FootballSchoolCard card={card} index={index} />
                {!firstSchoolNoted ? (
                  <button
                    type="button"
                    className="text-xs text-muted underline-offset-2 hover:text-gold hover:underline"
                    onClick={() => {
                      setFirstSchoolNoted(true);
                      trackFootballEvent("first_school_added", {
                        readiness: plan.readiness,
                        previewCount: plan.targetPreview.length,
                      });
                    }}
                  >
                    Add to my shortlist note
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        ) : plan.mode === "preview" ? null : (
          <p className="text-sm text-muted">
            Preview appears when real engine targets are available.
          </p>
        )}
      </section>

      <section className="space-y-3">
        <p className="font-hud text-xs uppercase tracking-wider text-gold">
          What would improve this result
        </p>
        <ul className="space-y-2 text-sm text-white/90">
          {plan.improvementHints.map((hint) => (
            <li key={hint}>· {hint}</li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-wider text-gold">
          One optional improvement
        </p>
        <FootballResultSectionBoundary
          fallback={
            <p className="text-sm text-muted">
              Optional profile improvements will appear after you save your board.
            </p>
          }
        >
          <ProgressiveProfilePanel
            sessionId={plan.sessionId}
            boardBuiltAt={plan.status === "completed" ? new Date().toISOString() : null}
            hasShortlist={plan.targetPreview.length > 0}
            missingFilmProof={plan.proofGaps.some((g) => /film/i.test(g.label))}
            proofGapNextAction={plan.proofGaps.length > 0}
            hideCompletionGroups
            onModuleOpened={(moduleId) => {
              trackFootballEvent("progressive_module_opened", {
                moduleId,
                readiness: plan.readiness,
                youthPath: plan.youthPath,
              });
            }}
            onModuleCompleted={(moduleId) => {
              trackFootballEvent("progressive_module_completed", {
                moduleId,
                readiness: plan.readiness,
              });
            }}
          />
        </FootballResultSectionBoundary>
      </section>

      {allowSaveBoard ? (
        <FootballResultSectionBoundary
          fallback={
            <GlassPanel className="space-y-2 border border-gold/25 bg-gold/5 p-5">
              <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
                Save your board · Private beta
              </p>
              <p className="text-sm text-white/90">
                Save Board is available after sign-in. Your anonymous preview remains on this
                device — refresh and open your game plan again if this panel failed to load.
              </p>
            </GlassPanel>
          }
        >
          <FootballSaveBoardPanel plan={plan} />
        </FootballResultSectionBoundary>
      ) : plan.accountLinked ? (
        <GlassPanel className="space-y-3 border border-emerald-400/25 bg-emerald-400/5 p-5">
          <p className="font-hud text-xs uppercase tracking-[0.25em] text-emerald-200">
            Public board saved
          </p>
          <p className="text-sm text-white/90">
            This board is linked to your signed-in account and will remain available in
            Recruiting FitMap. Private Passport, family notes, and Autopilot remain locked
            until legal setup is complete.
          </p>
          <Link
            href={`/dashboard/recruiting-fitmap?session=${encodeURIComponent(plan.sessionId)}`}
            className="inline-flex min-h-11 items-center rounded-sm border border-electric/35 bg-electric/10 px-4 font-hud text-xs uppercase tracking-wider text-electric"
          >
            Open Recruiting FitMap
          </Link>
        </GlassPanel>
      ) : (
        <GlassPanel className="space-y-2 border border-white/15 p-5">
          <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
            Saving unavailable in this beta
          </p>
          <p className="text-sm text-white/90">
            Account-linked saving is turned off, so this plan is not stored to an
            account and will not follow you to another device. Copy anything you want
            to keep, then request manual beta onboarding below.
          </p>
        </GlassPanel>
      )}

      <p className="text-xs text-muted">
        Momentum, not magic. This plan organizes readiness and next steps — it does not
        promise offers, scholarships, or replies.
      </p>
    </div>
  );
}

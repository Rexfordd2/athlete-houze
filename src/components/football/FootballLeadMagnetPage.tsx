"use client";

import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { FootballGamePlanResultView } from "@/components/football/FootballGamePlanResultView";
import { useFootballGamePlan } from "@/components/football/useFootballGamePlan";
import { RecruitingIntakeForm } from "@/components/recruiting-board/RecruitingIntakeForm";
import { ManualBetaOnboardingCta } from "@/components/recruiting-board/public/ManualBetaOnboardingCta";
import { ProductChrome } from "@/components/athlete-houze/ProductChrome";
import { OpportunityScanPage } from "@/components/launch/OpportunityScanPage";
import { CarbonBackground } from "@/components/ui/CarbonBackground";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { GlowButton } from "@/components/ui/GlowButton";
import {
  clearAnonymousFootballSessionId,
  readAnonymousFootballSessionId,
  writeAnonymousFootballSessionId,
} from "@/lib/football-lead-magnet/anonymous-store";
import { trackFootballEvent } from "@/lib/football-lead-magnet/analytics";
import { useReducedMotion } from "@/hooks/useReducedMotion";

type Phase = "landing" | "intake" | "result";

function subscribeAnonymousSession(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => onStoreChange();
  window.addEventListener("storage", handler);
  return () => window.removeEventListener("storage", handler);
}

function FootballLeadMagnetContent({
  privateSavingEnabled,
  experience = "football",
}: {
  privateSavingEnabled: boolean;
  experience?: "football" | "opportunity-scan";
}) {
  const searchParams = useSearchParams();
  const reduced = useReducedMotion();
  const querySession = searchParams.get("session");
  const anonSessionId = useSyncExternalStore(
    subscribeAnonymousSession,
    readAnonymousFootballSessionId,
    () => null,
  );
  const [forceIntake, setForceIntake] = useState(false);
  const [builtSessionId, setBuiltSessionId] = useState<string | null>(null);

  // A session built during this visit must outrank an older ?session= URL.
  // Otherwise a completed new intake can appear to return the previous beta board.
  const sessionId =
    builtSessionId || (forceIntake ? null : querySession || anonSessionId);
  const phase: Phase = forceIntake ? "intake" : sessionId ? "result" : "landing";

  const { data, loading, error } = useFootballGamePlan(
    phase === "result" ? sessionId : null,
  );

  useEffect(() => {
    trackFootballEvent("football_page_view");
  }, []);

  useEffect(() => {
    if (querySession) {
      writeAnonymousFootballSessionId(querySession);
    }
  }, [querySession]);

  function startIntake() {
    setForceIntake(true);
  }

  function startNewIntake() {
    clearAnonymousFootballSessionId();
    setBuiltSessionId(null);
    setForceIntake(true);

    // Remove only the resumed board identity before the new build. The completed
    // intake remains client-side, avoiding the Worker RSC remount that can happen
    // when the URL is rewritten during the result transition. After a reload,
    // the newly written anonymous session is now authoritative.
    if (typeof window !== "undefined" && querySession) {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.delete("session");
      const search = nextUrl.searchParams.toString();
      window.history.replaceState(
        window.history.state,
        "",
        nextUrl.pathname + (search ? "?" + search : "") + nextUrl.hash,
      );
    }
  }

  function handleBuilt(nextSessionId: string) {
    writeAnonymousFootballSessionId(nextSessionId);
    setBuiltSessionId(nextSessionId);
    setForceIntake(false);
    trackFootballEvent("intake_completed", {
      mode: "building",
    });
    // Keep the result transition in client state only. Updating the URL via
    // history/router here can trigger an App Router RSC remount that fails on
    // Workers and replaces the page with __next_error__ before Save Board paints.
  }

  return (
    <ProductChrome>
      {phase === "landing" && experience === "opportunity-scan" ? (
        <OpportunityScanPage onStart={startIntake} />
      ) : null}

      {phase === "landing" && experience === "football" ? (
        <CarbonBackground className="relative min-h-[100svh] overflow-hidden pt-20">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_40%_10%,rgba(201,169,98,0.14),transparent_50%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_80%,rgba(0,180,255,0.1),transparent_45%)]" />
          <div className="relative z-10 mx-auto flex min-h-[calc(100svh-5rem)] w-full max-w-4xl flex-col justify-center px-4 py-10 sm:px-6">
            <motion.div
              className="space-y-6 text-center"
              initial={reduced ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            >
              <p className="font-display text-xs tracking-[0.35em] text-gold md:text-sm">
                ATHLETE HOUZE · FOOTBALL
              </p>
              <h1 className="font-display text-3xl leading-tight tracking-wide text-white text-balance sm:text-4xl md:text-5xl">
                Build Your Free Football Recruiting Game Plan
              </h1>
              <p className="mx-auto max-w-2xl text-base leading-relaxed text-muted md:text-lg">
                Build a personalized Best 25 from the current football-program universe,
                then explore every matching program by state and level — before we ask you
                to finish a full profile.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <GlowButton
                  type="button"
                  onClick={startIntake}
                  className="min-h-12 px-6 py-3 text-sm"
                >
                  Build Your Free Football Recruiting Game Plan
                </GlowButton>
              </div>
              <p className="text-xs text-muted">
                Anonymous preview · no mass outreach · no fictional schools · momentum,
                not magic.
              </p>
            </motion.div>

            <motion.ul
              className="mx-auto mt-12 max-w-xl space-y-2 text-left text-sm text-white/80"
              initial={reduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15, duration: 0.45 }}
            >
              {[
                "Recruiting-stage diagnosis",
                "Personalized Best 25 plus the full searchable program directory",
                "Ready to Contact · Contact Carefully · Build First",
              ].map((item) => (
                <li key={item}>· {item}</li>
              ))}
            </motion.ul>
          </div>
        </CarbonBackground>
      ) : null}

      {phase === "intake" ? (
        <div className="mx-auto max-w-3xl space-y-6 px-4 py-24 sm:px-6">
          <div className="space-y-2">
            <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
              {experience === "opportunity-scan" ? "3–5 minutes · football only" : "3–5 minutes"}
            </p>
            <h1 className="font-display text-3xl text-white">
              {experience === "opportunity-scan"
                ? "Athlete Opportunity Scan"
                : "Build Your Free Football Recruiting Game Plan"}
            </h1>
            <p className="text-sm text-muted">
              Public recruiting info only. Position, graduation year, and geography are required.
              Film, GPA, and goals are optional. Answers stay on this device if you go back or hit
              a recoverable error.
            </p>
          </div>
          <RecruitingIntakeForm
            onBuilt={handleBuilt}
            submitLabel="Build Your Free Football Recruiting Game Plan"
            submittingLabel="Building your game plan…"
            onIntakeStarted={() => trackFootballEvent("intake_started")}
          />
        </div>
      ) : null}

      {phase === "result" ? (
        <div className="mx-auto max-w-5xl space-y-6 px-4 py-24 sm:px-6">
          {loading && !data ? (
            <GlassPanel className="animate-pulse space-y-3 p-6" aria-busy="true">
              <div className="h-6 w-48 rounded-sm bg-white/10" />
              <div className="h-4 w-full max-w-md rounded-sm bg-white/5" />
              <p className="text-sm text-muted">Loading your game plan…</p>
            </GlassPanel>
          ) : null}
          {error ? (
            <GlassPanel className="space-y-3 border border-red-500/30 p-5">
              <p className="font-hud text-xs uppercase tracking-wider text-red-200">
                Could not load plan
              </p>
              <p className="text-sm text-white/90">{error}</p>
              <GlowButton type="button" onClick={startNewIntake} className="px-4 py-2 text-xs">
                Start a new intake
              </GlowButton>
            </GlassPanel>
          ) : null}
          {data ? (
            <FootballGamePlanResultView
              plan={data}
              allowSaveBoard={privateSavingEnabled}
              onStartNewIntake={startNewIntake}
            />
          ) : null}
          <ManualBetaOnboardingCta
            context="football-result"
            privateSavingEnabled={privateSavingEnabled}
          />
        </div>
      ) : null}
    </ProductChrome>
  );
}

export function FootballLeadMagnetPage({
  privateSavingEnabled,
  experience = "football",
}: {
  /** Resolved server-side from the legal-document gate. */
  privateSavingEnabled: boolean;
  experience?: "football" | "opportunity-scan";
}) {
  return (
    <Suspense
      fallback={
        <ProductChrome>
          <div className="mx-auto max-w-3xl px-4 py-24 text-sm text-muted">
            Loading football recruiting game plan…
          </div>
        </ProductChrome>
      }
    >
      <FootballLeadMagnetContent
        privateSavingEnabled={privateSavingEnabled}
        experience={experience}
      />
    </Suspense>
  );
}

"use client";

import { useEffect, useState } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { cn } from "@/lib/cn";
import {
  FITMAP_DIMENSION_LABELS,
  FITMAP_EVAL_DISCLAIMER,
  FITMAP_EVAL_INTRO,
  FITMAP_FACTOR_STATUS_LABELS,
} from "@/lib/fitmap/copy";
import type { FitMapEvaluationSnapshot, FitMapFactorStatus } from "@/lib/fitmap/engine";
import { authorizedRecruitingBoardFetch } from "@/lib/recruiting-board/authorized-board-fetch";

const STATUS_STYLES: Record<FitMapFactorStatus, string> = {
  aligned: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
  mixed: "border-sky-500/30 bg-sky-500/10 text-sky-100",
  conflict: "border-amber-500/30 bg-amber-500/10 text-amber-100",
  unknown: "border-white/15 bg-white/5 text-white/70",
};

interface FitMapFactorPanelProps {
  sessionId: string;
}

export function FitMapFactorPanel({ sessionId }: FitMapFactorPanelProps) {
  const [evaluations, setEvaluations] = useState<FitMapEvaluationSnapshot[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    authorizedRecruitingBoardFetch(
      `/api/recruiting-board/${encodeURIComponent(sessionId)}/fitmap/evaluations`,
    )
      .then(async (res) => {
        const json = (await res.json()) as {
          evaluations?: FitMapEvaluationSnapshot[];
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setError(json.error ?? "Could not load factor readings.");
          return;
        }
        setEvaluations(Array.isArray(json.evaluations) ? json.evaluations : []);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load factor readings.");
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  return (
    <section className="space-y-3" aria-labelledby="fitmap-factors-heading">
      <h2 id="fitmap-factors-heading" className="font-display text-xl text-white">
        Factor readings
      </h2>
      <p className="max-w-3xl text-sm text-muted">{FITMAP_EVAL_INTRO}</p>

      {evaluations == null && !error ? (
        <p className="text-sm text-muted" role="status" aria-live="polite">
          Loading factor readings…
        </p>
      ) : null}

      {error ? <p className="text-sm text-muted">{error}</p> : null}

      {evaluations?.length === 0 ? (
        <GlassPanel>
          <p className="text-sm text-muted">
            No shortlist schools to evaluate yet. Finish the board shortlist first.
          </p>
        </GlassPanel>
      ) : null}

      {evaluations?.map((snapshot) => (
        <GlassPanel key={snapshot.targetId ?? snapshot.generatedAt} className="space-y-3">
          <h3 className="font-display text-lg text-white">
            {snapshot.organizationName ?? "Unnamed program"}
          </h3>
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {snapshot.factors.map((item) => (
              <li key={item.dimension} className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium text-white">
                    {FITMAP_DIMENSION_LABELS[item.dimension]}
                  </p>
                  <span
                    className={cn(
                      "rounded-sm border px-2 py-0.5 font-hud text-[10px] uppercase tracking-wider",
                      STATUS_STYLES[item.status],
                    )}
                  >
                    {FITMAP_FACTOR_STATUS_LABELS[item.status]}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-white/70">{item.explanation}</p>
                <p className="text-xs text-muted">Preference used: {item.athletePreferenceUsed}</p>
                {item.missingInformation.length > 0 ? (
                  <p className="text-xs text-muted">
                    Missing: {item.missingInformation.join("; ")}
                  </p>
                ) : null}
                <p className="text-xs text-muted">{item.nextVerificationAction}</p>
              </li>
            ))}
          </ul>
        </GlassPanel>
      ))}
      <p className="max-w-3xl text-xs text-muted">{FITMAP_EVAL_DISCLAIMER}</p>
    </section>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { cn } from "@/lib/cn";
import {
  FITMAP_DECISION_DISCLAIMER,
  FITMAP_DECISION_INTRO,
  FITMAP_DECISION_LABELS,
  FITMAP_DECISION_NOTE_HINT,
  FITMAP_DECISION_SAVE_ERROR,
  FITMAP_DECISION_UNAVAILABLE,
} from "@/lib/fitmap/copy";
import {
  FITMAP_DECISIONS,
  isFitMapDecisionKind,
  type FitMapDecisionKind,
  type FitMapDecisionRecord,
} from "@/lib/fitmap/decisions";
import { authorizedRecruitingBoardFetch } from "@/lib/recruiting-board/authorized-board-fetch";
import type { CollegeFitShortlistItem } from "@/lib/recruiting-board/college-fit-shortlist";

type DecisionLoadState = "loading" | "ready" | "unavailable" | "error";

interface FitMapDecisionListProps {
  sessionId: string;
  items: CollegeFitShortlistItem[];
}

function decisionsByTarget(records: FitMapDecisionRecord[]): Map<string, FitMapDecisionRecord> {
  return new Map(records.map((record) => [record.targetId, record]));
}

export function FitMapDecisionList({ sessionId, items }: FitMapDecisionListProps) {
  const [loadState, setLoadState] = useState<DecisionLoadState>("loading");
  const [records, setRecords] = useState<FitMapDecisionRecord[]>([]);
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [pendingTargetId, setPendingTargetId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const byTarget = useMemo(() => decisionsByTarget(records), [records]);

  useEffect(() => {
    let cancelled = false;

    authorizedRecruitingBoardFetch(`/api/recruiting-board/${encodeURIComponent(sessionId)}/fitmap`)
      .then(async (res) => {
        const json = (await res.json()) as {
          decisions?: FitMapDecisionRecord[];
          code?: string;
          error?: string;
        };
        if (cancelled) return;
        if (res.status === 503 && json.code === "SCHEMA_NOT_READY") {
          setLoadState("unavailable");
          return;
        }
        if (!res.ok) {
          setLoadState("error");
          return;
        }
        const next = Array.isArray(json.decisions) ? json.decisions : [];
        setRecords(next);
        setDraftNotes(
          Object.fromEntries(next.map((record) => [record.targetId, record.explanation])),
        );
        setLoadState("ready");
      })
      .catch(() => {
        if (!cancelled) setLoadState("error");
      });

    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const saveDecision = useCallback(
    async (targetId: string, decision: FitMapDecisionKind) => {
      setPendingTargetId(targetId);
      setSaveError(null);
      try {
        const res = await authorizedRecruitingBoardFetch(
          `/api/recruiting-board/${encodeURIComponent(sessionId)}/fitmap`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              targetId,
              decision,
              explanation: draftNotes[targetId] ?? "",
            }),
          },
        );
        const json = (await res.json()) as {
          decision?: FitMapDecisionRecord;
          code?: string;
          error?: string;
        };
        if (res.status === 503 && json.code === "SCHEMA_NOT_READY") {
          setLoadState("unavailable");
          return;
        }
        if (!res.ok || !json.decision || !isFitMapDecisionKind(json.decision.decision)) {
          setSaveError(json.error ?? FITMAP_DECISION_SAVE_ERROR);
          return;
        }
        setRecords((current) => {
          const next = current.filter((record) => record.targetId !== targetId);
          next.push(json.decision!);
          return next;
        });
      } catch {
        setSaveError(FITMAP_DECISION_SAVE_ERROR);
      } finally {
        setPendingTargetId(null);
      }
    },
    [draftNotes, sessionId],
  );

  if (items.length === 0) return null;

  return (
    <section className="space-y-3" aria-labelledby="fitmap-decisions-heading">
      <h2 id="fitmap-decisions-heading" className="font-display text-xl text-white">
        Keep, compare, or drop
      </h2>
      <p className="max-w-3xl text-sm text-muted">{FITMAP_DECISION_INTRO}</p>

      {loadState === "loading" ? (
        <p className="text-sm text-muted" role="status" aria-live="polite">
          Loading your FitMap notes…
        </p>
      ) : null}

      {loadState === "unavailable" ? (
        <GlassPanel>
          <p className="text-sm text-muted">{FITMAP_DECISION_UNAVAILABLE}</p>
        </GlassPanel>
      ) : null}

      {loadState === "error" ? (
        <GlassPanel>
          <p className="text-sm text-muted">{FITMAP_DECISION_SAVE_ERROR}</p>
        </GlassPanel>
      ) : null}

      {loadState === "ready"
        ? items.map((item) => {
            const current = byTarget.get(item.targetId);
            const selected = current?.decision;
            const busy = pendingTargetId === item.targetId;
            return (
              <GlassPanel key={item.targetId} className="space-y-3">
                <div className="space-y-1">
                  <h3 className="font-display text-lg text-white">{item.organizationName}</h3>
                  <p className="text-xs text-muted">
                    {item.level}
                    {item.location ? ` · ${item.location}` : ""}
                  </p>
                </div>
                <div
                  className="flex flex-wrap gap-2"
                  role="group"
                  aria-label={`FitMap decision for ${item.organizationName}`}
                >
                  {FITMAP_DECISIONS.map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      disabled={busy}
                      aria-pressed={selected === kind}
                      onClick={() => void saveDecision(item.targetId, kind)}
                      className={cn(
                        "inline-flex min-h-11 items-center rounded-sm border px-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50",
                        selected === kind
                          ? "border-gold/50 bg-gold/20 text-gold"
                          : "border-white/15 bg-white/5 text-white hover:bg-white/10",
                      )}
                    >
                      {FITMAP_DECISION_LABELS[kind]}
                    </button>
                  ))}
                </div>
                <label className="block space-y-1">
                  <span className="font-hud text-[10px] uppercase tracking-wider text-muted">
                    Optional note
                  </span>
                  <textarea
                    value={draftNotes[item.targetId] ?? current?.explanation ?? ""}
                    onChange={(event) =>
                      setDraftNotes((notes) => ({
                        ...notes,
                        [item.targetId]: event.target.value,
                      }))
                    }
                    rows={2}
                    maxLength={500}
                    disabled={busy}
                    className="min-h-11 w-full rounded-sm border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-gold/40 focus-visible:ring-2 focus-visible:ring-gold/60"
                  />
                  <span className="block text-xs text-muted">{FITMAP_DECISION_NOTE_HINT}</span>
                </label>
                {current ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="text-xs text-white/70">
                      Current label: {FITMAP_DECISION_LABELS[current.decision]}
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void saveDecision(item.targetId, current.decision)}
                      className="inline-flex min-h-11 items-center text-sm text-gold underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50"
                    >
                      Save note
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-muted">No planning label saved yet.</p>
                )}
              </GlassPanel>
            );
          })
        : null}

      {saveError ? (
        <p className="text-sm text-red-300" role="alert">
          {saveError}
        </p>
      ) : null}
      <p className="max-w-3xl text-xs text-muted">{FITMAP_DECISION_DISCLAIMER}</p>
    </section>
  );
}

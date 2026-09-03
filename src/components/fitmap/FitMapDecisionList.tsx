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

    authorizedRecruitingBoardFetch(
      "/api/recruiting-board/" + encodeURIComponent(sessionId) + "/fitmap",
    )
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
          "/api/recruiting-board/" + encodeURIComponent(sessionId) + "/fitmap",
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

  const decidedCount = records.filter((record) => isFitMapDecisionKind(record.decision)).length;

  return (
    <section className="space-y-4" aria-labelledby="fitmap-decisions-heading">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-hud text-xs uppercase tracking-[0.16em] text-gold">Board decisions</p>
          <h2 id="fitmap-decisions-heading" className="mt-1 font-display text-xl text-white">
            Keep, compare, or drop
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-white/50">
            {FITMAP_DECISION_INTRO}
          </p>
        </div>
        <p className="shrink-0 rounded-full border border-white/10 bg-black/20 px-3 py-1.5 text-xs text-white/50">
          {decidedCount} of {items.length} decided
        </p>
      </div>

      {loadState === "loading" ? (
        <div className="space-y-2" role="status" aria-label="Loading FitMap decisions">
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="h-20 animate-pulse rounded-lg border border-white/10 bg-white/[0.035]"
            />
          ))}
        </div>
      ) : null}

      {loadState === "unavailable" ? (
        <GlassPanel>
          <p className="text-sm text-white/55">{FITMAP_DECISION_UNAVAILABLE}</p>
        </GlassPanel>
      ) : null}

      {loadState === "error" ? (
        <GlassPanel>
          <p className="text-sm text-white/55">{FITMAP_DECISION_SAVE_ERROR}</p>
        </GlassPanel>
      ) : null}

      {loadState === "ready" ? (
        <ol className="space-y-2">
          {items.map((item) => {
            const current = byTarget.get(item.targetId);
            const selected = current?.decision;
            const busy = pendingTargetId === item.targetId;
            const hasNote = Boolean((draftNotes[item.targetId] ?? current?.explanation ?? "").trim());

            return (
              <li
                key={item.targetId}
                className="rounded-lg border border-white/10 bg-black/15 p-3 sm:p-4"
              >
                <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="break-words font-display text-base text-white sm:text-lg">
                        {item.organizationName}
                      </h3>
                      {selected ? (
                        <span className="rounded-full border border-gold/30 bg-gold/10 px-2 py-1 text-[10px] uppercase tracking-wider text-gold-light">
                          {FITMAP_DECISION_LABELS[selected]}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs text-white/40">
                      {item.level}
                      {item.location ? " · " + item.location : ""}
                    </p>
                  </div>

                  <div
                    className="grid grid-cols-3 gap-1 rounded-lg border border-white/10 bg-black/20 p-1"
                    role="group"
                    aria-label={"FitMap decision for " + item.organizationName}
                  >
                    {FITMAP_DECISIONS.map((kind) => (
                      <button
                        key={kind}
                        type="button"
                        disabled={busy}
                        aria-pressed={selected === kind}
                        onClick={() => void saveDecision(item.targetId, kind)}
                        className={cn(
                          "inline-flex min-h-10 items-center justify-center rounded-md px-3 text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-45",
                          selected === kind
                            ? "bg-gold/20 text-gold-light shadow-[inset_0_0_0_1px_rgba(201,169,98,0.3)]"
                            : "text-white/55 hover:bg-white/5 hover:text-white",
                        )}
                      >
                        {busy && selected !== kind ? "…" : FITMAP_DECISION_LABELS[kind]}
                      </button>
                    ))}
                  </div>
                </div>

                <details
                  defaultOpen={hasNote}
                  className="group mt-3 border-t border-white/10 pt-2"
                >
                  <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between text-sm text-white/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60 [&::-webkit-details-marker]:hidden">
                    <span>{hasNote ? "Edit decision note" : "Add optional note"}</span>
                    <span className="text-electric transition group-open:rotate-45" aria-hidden="true">
                      +
                    </span>
                  </summary>
                  <div className="space-y-2 pt-2">
                    <label className="block">
                      <span className="sr-only">Optional note for {item.organizationName}</span>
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
                        placeholder="Why does this label make sense? What still needs verification?"
                        className="min-h-20 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-base text-white outline-none placeholder:text-white/25 focus:border-gold/40 focus-visible:ring-2 focus-visible:ring-gold/40 disabled:opacity-45"
                      />
                    </label>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <span className="text-xs text-white/35">{FITMAP_DECISION_NOTE_HINT}</span>
                      {current ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void saveDecision(item.targetId, current.decision)}
                          className="inline-flex min-h-10 items-center justify-center rounded-md border border-gold/30 bg-gold/10 px-3 font-hud text-xs uppercase tracking-wider text-gold-light disabled:opacity-45"
                        >
                          {busy ? "Saving…" : "Save note"}
                        </button>
                      ) : (
                        <span className="text-xs text-white/35">
                          Choose Keep, Compare, or Drop before saving a note.
                        </span>
                      )}
                    </div>
                  </div>
                </details>
              </li>
            );
          })}
        </ol>
      ) : null}

      {saveError ? (
        <p
          className="rounded-lg border border-red-400/25 bg-red-400/10 px-3 py-2 text-sm text-red-200"
          role="alert"
        >
          {saveError}
        </p>
      ) : null}

      <p className="max-w-3xl text-xs leading-relaxed text-white/40">
        {FITMAP_DECISION_DISCLAIMER}
      </p>
    </section>
  );
}

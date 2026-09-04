"use client";

import { useCallback, useEffect, useState } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  FITMAP_RESEARCH_DISCLAIMER,
  FITMAP_RESEARCH_INTRO,
} from "@/lib/fitmap/copy";
import { summarizeStyleTags } from "@/lib/fitmap/research/style-taxonomy";
import type {
  FitMapResearchFactRecord,
  FitMapResearchSourceRecord,
  FitMapStaffChangeEventRecord,
  FitMapVerificationQueueRecord,
} from "@/lib/fitmap/research/types";

interface ReviewPayload {
  queue: FitMapVerificationQueueRecord[];
  sources: FitMapResearchSourceRecord[];
  facts: FitMapResearchFactRecord[];
  staffChanges: FitMapStaffChangeEventRecord[];
}

function factSummary(fact: FitMapResearchFactRecord): string {
  if (fact.factKind === "scheme" && fact.factValue && typeof fact.factValue === "object") {
    const value = fact.factValue as {
      tags?: string[];
      evidenceClass?: FitMapResearchSourceRecord["evidenceClass"];
    };
    const summary = summarizeStyleTags({
      tags: value.tags ?? [],
      evidenceClass: value.evidenceClass ?? "inferred",
    });
    return `${summary.evidenceKind}: ${summary.knownTags.join(", ") || "no known tags"}`;
  }
  try {
    return JSON.stringify(fact.factValue);
  } catch {
    return "Unreadable value";
  }
}

export function FitMapResearchReview() {
  const [payload, setPayload] = useState<ReviewPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [correctDrafts, setCorrectDrafts] = useState<Record<string, string>>({});

  const load = useCallback(() => {
    fetch("/api/fitmap/research")
      .then(async (res) => {
        const json = (await res.json()) as ReviewPayload & { error?: string };
        if (!res.ok) {
          throw new Error(json.error || "Could not load the review queue.");
        }
        setPayload({
          queue: json.queue ?? [],
          sources: json.sources ?? [],
          facts: json.facts ?? [],
          staffChanges: json.staffChanges ?? [],
        });
        setError(null);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not load the review queue.");
      });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function reviewFact(
    factId: string,
    action: "approve" | "correct" | "stale" | "reject",
  ) {
    setPending(factId);
    try {
      let factValue: unknown;
      if (action === "correct") {
        const raw = correctDrafts[factId]?.trim();
        if (!raw) {
          setError("Corrected facts need a replacement value.");
          return;
        }
        try {
          factValue = JSON.parse(raw);
        } catch {
          factValue = raw;
        }
      }
      const res = await fetch("/api/fitmap/research/review", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ factId, action, factValue }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Review failed.");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Review failed.");
    } finally {
      setPending(null);
    }
  }

  async function resolveQueue(queueId: string, queueStatus: "resolved" | "rejected") {
    setPending(queueId);
    try {
      const res = await fetch("/api/fitmap/research/review", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ queueId, queueStatus }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Queue update failed.");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Queue update failed.");
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted">{FITMAP_RESEARCH_INTRO}</p>
      <p className="text-xs text-muted">{FITMAP_RESEARCH_DISCLAIMER}</p>
      {error ? <p className="text-sm text-red-300">{error}</p> : null}

      <GlassPanel>
        <h3 className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Verification queue
        </h3>
        <ul className="mt-3 space-y-3">
          {(payload?.queue ?? []).length === 0 ? (
            <li className="text-sm text-muted">No open verification items.</li>
          ) : (
            payload?.queue.map((item) => (
              <li key={item.id} className="border-t border-white/10 pt-3">
                <p className="text-sm text-white">{item.title}</p>
                <p className="text-xs text-muted">
                  {item.queueKind} · {item.detail}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="font-hud text-xs uppercase tracking-wider text-electric"
                    disabled={pending === item.id}
                    onClick={() => resolveQueue(item.id, "resolved")}
                  >
                    Resolve
                  </button>
                  <button
                    type="button"
                    className="font-hud text-xs uppercase tracking-wider text-muted"
                    disabled={pending === item.id}
                    onClick={() => resolveQueue(item.id, "rejected")}
                  >
                    Reject
                  </button>
                </div>
              </li>
            ))
          )}
        </ul>
      </GlassPanel>

      <GlassPanel>
        <h3 className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Program facts
        </h3>
        <ul className="mt-3 space-y-4">
          {(payload?.facts ?? []).length === 0 ? (
            <li className="text-sm text-muted">No stored facts yet.</li>
          ) : (
            payload?.facts.map((fact) => (
              <li key={fact.id} className="border-t border-white/10 pt-3">
                <p className="text-sm text-white">
                  {fact.factKind}:{fact.factKey} · {fact.reviewStatus}
                </p>
                <p className="text-xs text-muted">{factSummary(fact)}</p>
                <label className="mt-2 block text-xs text-muted">
                  Correction
                  <input
                    className="mt-1 w-full rounded-sm border border-white/10 bg-black/30 px-2 py-1 text-white"
                    value={correctDrafts[fact.id] ?? ""}
                    onChange={(event) =>
                      setCorrectDrafts((current) => ({
                        ...current,
                        [fact.id]: event.target.value,
                      }))
                    }
                  />
                </label>
                <div className="mt-2 flex flex-wrap gap-3">
                  <button
                    type="button"
                    className="font-hud text-xs uppercase tracking-wider text-electric"
                    disabled={pending === fact.id}
                    onClick={() => reviewFact(fact.id, "approve")}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    className="font-hud text-xs uppercase tracking-wider text-gold"
                    disabled={pending === fact.id}
                    onClick={() => reviewFact(fact.id, "correct")}
                  >
                    Correct
                  </button>
                  <button
                    type="button"
                    className="font-hud text-xs uppercase tracking-wider text-muted"
                    disabled={pending === fact.id}
                    onClick={() => reviewFact(fact.id, "stale")}
                  >
                    Mark stale
                  </button>
                  <button
                    type="button"
                    className="font-hud text-xs uppercase tracking-wider text-red-300"
                    disabled={pending === fact.id}
                    onClick={() => reviewFact(fact.id, "reject")}
                  >
                    Reject
                  </button>
                </div>
              </li>
            ))
          )}
        </ul>
      </GlassPanel>

      <GlassPanel>
        <h3 className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Coach tracker alerts
        </h3>
        <ul className="mt-3 space-y-3">
          {(payload?.staffChanges ?? []).length === 0 ? (
            <li className="text-sm text-muted">No source-backed staff changes.</li>
          ) : (
            payload?.staffChanges.map((event) => (
              <li key={event.id} className="text-sm text-white">
                {event.alertMessage}: {event.changeKind} · {event.personIdentity} (
                {event.role})
              </li>
            ))
          )}
        </ul>
        {(payload?.sources ?? []).length > 0 ? (
          <p className="mt-4 text-xs text-muted">
            {payload?.sources.length} named source
            {payload?.sources.length === 1 ? "" : "s"} on file. Official URLs are
            recorded, not scraped.
          </p>
        ) : null}
      </GlassPanel>
    </div>
  );
}

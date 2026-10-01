"use client";

import { useEffect, useState } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { authorizedRecruitingBoardFetch } from "@/lib/recruiting-board/authorized-board-fetch";
import type { DraftTriggerSuggestion } from "@/lib/recruiting-board/message-studio/draft-triggers";

export function DraftTriggerInbox({ sessionId }: { sessionId: string }) {
  const [suggestions, setSuggestions] = useState<DraftTriggerSuggestion[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    authorizedRecruitingBoardFetch(
      `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/draft-triggers`,
    )
      .then(async (response) => {
        if (!response.ok) return;
        const body = (await response.json()) as { suggestions?: DraftTriggerSuggestion[] };
        if (!cancelled) setSuggestions(body.suggestions ?? []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const visible = suggestions.filter(
    (row) => row.status === "suggested" || row.status === "editing" || row.status === "ready_to_copy",
  );
  const active = visible.find((row) => row.id === activeId) ?? null;

  async function patch(id: string, status: DraftTriggerSuggestion["status"], text?: string) {
    const response = await authorizedRecruitingBoardFetch(
      `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/draft-triggers`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, status, draftText: text }),
      },
    );
    if (!response.ok) return;
    const body = (await response.json()) as { suggestion: DraftTriggerSuggestion };
    setSuggestions((current) =>
      current.map((row) => (row.id === body.suggestion.id ? body.suggestion : row)),
    );
  }

  return (
    <GlassPanel>
      <h2 className="font-display text-lg text-white">
        {visible.length} reason{visible.length === 1 ? "" : "s"} to reach out
      </h2>
      <p className="mt-1 text-sm text-white/60">
        Athlete Houze never sends recruiting messages. Review, edit, copy, or dismiss.
      </p>
      <ul className="mt-4 space-y-2">
        {visible.map((row) => (
          <li key={row.id} className="rounded-sm border border-white/10 p-3">
            <p className="text-white">{row.organizationName}</p>
            <p className="text-sm text-white/60">{row.whyThisDraftExists}</p>
            {row.researchOnly ? (
              <p className="mt-1 text-xs uppercase tracking-wider text-amber-200">Research only</p>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className="min-h-11 rounded-sm border border-white/15 px-3 text-sm text-electric"
                onClick={() => {
                  setActiveId(row.id);
                  setDraftText(row.draftText);
                  void patch(row.id, "editing");
                }}
              >
                Review
              </button>
              <button
                type="button"
                className="min-h-11 rounded-sm border border-white/15 px-3 text-sm text-white/80"
                onClick={() => void patch(row.id, "dismissed")}
              >
                Dismiss
              </button>
            </div>
          </li>
        ))}
      </ul>
      {active ? (
        <div className="mt-4 space-y-3">
          <label className="block text-sm text-white/80">
            Edit draft
            <textarea
              value={draftText}
              onChange={(event) => setDraftText(event.target.value)}
              className="mt-2 min-h-32 w-full rounded-sm border border-white/15 bg-black/40 p-3 text-white"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="min-h-11 rounded-sm border border-electric/40 px-3 text-sm text-electric"
              onClick={() => void patch(active.id, "ready_to_copy", draftText)}
            >
              Save edits
            </button>
            <button
              type="button"
              className="min-h-11 rounded-sm bg-electric/20 px-3 text-sm text-electric"
              onClick={async () => {
                await navigator.clipboard.writeText(draftText);
                setCopied(true);
                await patch(active.id, "copied", draftText);
              }}
            >
              Copy
            </button>
          </div>
          {copied ? <p className="text-xs text-white/45">Copied. Athlete Houze did not send this.</p> : null}
        </div>
      ) : null}
    </GlassPanel>
  );
}

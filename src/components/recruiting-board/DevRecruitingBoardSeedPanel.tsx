"use client";

import { useState } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import type { SessionResumeSummary } from "@/lib/recruiting-board/session-resume-client";
import { writeStoredRecruitingSessionId } from "@/lib/recruiting-board/session-resume-client";

interface DevRecruitingBoardSeedPanelProps {
  onSeeded: (summary: SessionResumeSummary) => void;
}

export function DevRecruitingBoardSeedPanel({ onSeeded }: DevRecruitingBoardSeedPanelProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (process.env.NODE_ENV === "production") {
    return null;
  }

  async function handleSeed() {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/recruiting-board/dev-seed");
      const json = (await res.json()) as {
        error?: string;
        resume?: SessionResumeSummary;
        sessionId?: string;
      };

      if (!res.ok || !json.resume || !json.sessionId) {
        throw new Error(json.error ?? "Could not create dev demo board.");
      }

      writeStoredRecruitingSessionId(json.sessionId);
      onSeeded(json.resume);
    } catch (seedError) {
      setError(seedError instanceof Error ? seedError.message : "Could not create dev demo board.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <GlassPanel className="space-y-3 border border-dashed border-violet-500/30 bg-violet-500/5 p-4">
      <div className="space-y-1">
        <p className="text-sm font-medium text-violet-200">Developer demo shortcut</p>
        <p className="text-sm text-violet-100/90">
          Load a completed placeholder recruiting board without running a full board build.
        </p>
      </div>
      <button
        type="button"
        onClick={() => void handleSeed()}
        disabled={loading}
        className="inline-flex min-h-11 items-center justify-center rounded-sm border border-violet-400/40 bg-violet-500/10 px-4 py-2 text-sm font-medium text-violet-100 hover:bg-violet-500/20 disabled:opacity-60"
      >
        {loading ? "Creating demo board..." : "Load dev demo board"}
      </button>
      {error ? <p className="text-sm text-red-300">{error}</p> : null}
    </GlassPanel>
  );
}

"use client";

import { GlassPanel } from "@/components/ui/GlassPanel";
import { GlowButton } from "@/components/ui/GlowButton";
import type { SessionAthleteSnapshot, SurfaceId } from "@/lib/session-athlete";

const COPY: Record<
  SessionAthleteSnapshot["surfaceStatus"][SurfaceId],
  { title: string; body: string }
> = {
  loading: {
    title: "Loading",
    body: "Preparing this surface from the current session snapshot…",
  },
  incomplete: {
    title: "Information needed",
    body: "Complete the progressive recruiting intake to unlock this surface. Answers stay in this browser session only — a refresh clears them.",
  },
  empty: {
    title: "No results yet",
    body: "Intake is present but this surface has nothing to show. Revise filters or return to Overview.",
  },
  unavailable: {
    title: "Unavailable",
    body: "This integration or calculation is not available in the current beta.",
  },
  ready: {
    title: "Ready",
    body: "",
  },
};

export function SurfaceStatePanel({
  status,
  onStartIntake,
  onReset,
}: {
  status: SessionAthleteSnapshot["surfaceStatus"][SurfaceId];
  onStartIntake?: () => void;
  onReset?: () => void;
}) {
  if (status === "ready") return null;
  const copy = COPY[status];
  return (
    <GlassPanel className="space-y-3 border border-white/15 p-5">
      <div role="status" className="space-y-3">
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        {copy.title}
      </p>
      <p className="text-sm text-white/90">{copy.body}</p>
      <div className="flex flex-wrap gap-3">
        {onStartIntake ? (
          <GlowButton
            type="button"
            onClick={onStartIntake}
            className="min-h-11 px-4 py-2 text-xs"
          >
            Start session intake
          </GlowButton>
        ) : null}
        {onReset ? (
          <button
            type="button"
            onClick={onReset}
            className="min-h-11 rounded-sm border border-white/20 px-4 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Reset experience
          </button>
        ) : null}
      </div>
      </div>
    </GlassPanel>
  );
}

"use client";

import { useState, useTransition } from "react";
import { GlowButton } from "@/components/ui/GlowButton";
import { runManualOrchestrationAction } from "@/app/actions/orchestration-actions";
import { ReviewBadge } from "@/components/dashboard/ReviewBadge";
import { DemoMutationNotice } from "@/components/deployment/DemoMutationNotice";
import { GlassPanel } from "@/components/ui/GlassPanel";
import type { OrchestrationRunRow } from "@/lib/orchestration/types";

const ORCHESTRATION_FAILED = "The run did not finish. Try again shortly.";

interface OrchestrationPanelProps {
  latestRun: OrchestrationRunRow | null;
  mutationsEnabled?: boolean;
}

export function OrchestrationPanel({
  latestRun,
  mutationsEnabled = true,
}: OrchestrationPanelProps) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const gmRecommendation = latestRun?.gmRecommendation as
    | {
        headline?: string;
        topPriorities?: string[];
        selectedSpecialists?: Array<{ agentId: string; reason: string }>;
        executiveSummary?: string;
      }
    | undefined;

  const headline =
    gmRecommendation?.headline ?? latestRun?.summary ?? "No orchestration run yet";
  const priorities =
    (latestRun?.selectedPriorities as string[] | undefined) ??
    gmRecommendation?.topPriorities ??
    [];
  const specialists =
    gmRecommendation?.selectedSpecialists ?? [];
  const createdCount = (latestRun?.createdActionIds as string[] | undefined)?.length ?? 0;

  return (
    <GlassPanel>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
            AI Growth Staff
          </p>
          <h3 className="mt-1 font-display text-xl text-white">{headline}</h3>
        </div>
        {latestRun?.approvalStatus ? (
          <ReviewBadge
            approvalStatus={latestRun.approvalStatus}
            humanReviewRequired={latestRun.humanReviewRequired}
          />
        ) : null}
      </div>

      {latestRun ? (
        <div className="mt-4 space-y-3 text-sm text-white/85">
          <p>
            <span className="text-muted">Status:</span>{" "}
            <span className="capitalize">{latestRun.status.replace("_", " ")}</span>
          </p>
          {priorities.length > 0 ? (
            <div>
              <p className="text-muted">Selected priorities</p>
              <ul className="mt-1 list-inside list-disc">
                {priorities.slice(0, 5).map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {specialists.length > 0 ? (
            <div>
              <p className="text-muted">Specialist agents</p>
              <ul className="mt-1 space-y-1">
                {specialists.map((s) => (
                  <li key={s.agentId} className="text-xs">
                    <span className="text-gold">{s.agentId}</span>
                    {s.reason ? ` — ${s.reason}` : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <p>
            <span className="text-muted">Created actions:</span> {createdCount}
          </p>
          <p className="text-xs text-muted">
            Last run {new Date(latestRun.createdAt).toLocaleString()}
          </p>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted">
          Run a manual orchestration to generate current priorities and recommended actions.
        </p>
      )}

      <div className="mt-4 space-y-3">
        <DemoMutationNotice mutationsEnabled={mutationsEnabled} />
        <GlowButton
          disabled={pending || !mutationsEnabled}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              try {
                const result = await runManualOrchestrationAction();
                if (!result.success) setError(result.error ?? ORCHESTRATION_FAILED);
              } catch {
                setError(ORCHESTRATION_FAILED);
              }
            })
          }
        >
          {pending ? "Running…" : "Run AI Growth Staff"}
        </GlowButton>
        {error ? (
          <p role="status" className="text-xs text-rose-300">
            {error}
          </p>
        ) : null}
      </div>
    </GlassPanel>
  );
}

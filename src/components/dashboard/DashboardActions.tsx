"use client";

import { useState, useTransition } from "react";
import { GlowButton } from "@/components/ui/GlowButton";
import { DemoMutationNotice } from "@/components/deployment/DemoMutationNotice";
import { generateAutopilotPlanAction } from "@/app/actions/generate-autopilot-plan";
import { generateWeeklyReportAction } from "@/app/actions/generate-weekly-report";

interface DashboardActionsProps {
  mutationsEnabled?: boolean;
}

type ActionResult = { success: boolean; error?: string };

export function DashboardActions({ mutationsEnabled = true }: DashboardActionsProps) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<ActionResult>, fallback: string) {
    startTransition(async () => {
      setError(null);
      try {
        const result = await action();
        if (!result.success) setError(result.error ?? fallback);
      } catch {
        setError(fallback);
      }
    });
  }

  return (
    <div className="space-y-3">
      <DemoMutationNotice mutationsEnabled={mutationsEnabled} />
      <div className="flex flex-wrap gap-3">
        <GlowButton
          disabled={pending || !mutationsEnabled}
          onClick={() =>
            run(
              () => generateAutopilotPlanAction(),
              "Plan generation failed. Try again shortly.",
            )
          }
        >
          {pending ? "Generating…" : "Generate Autopilot Plan"}
        </GlowButton>
        <GlowButton
          variant="ghost"
          disabled={pending || !mutationsEnabled}
          onClick={() =>
            run(
              () => generateWeeklyReportAction(),
              "Report generation failed. Try again shortly.",
            )
          }
        >
          Generate Weekly Report
        </GlowButton>
      </div>
      {error ? (
        <p role="status" className="text-xs text-rose-300">
          {error}
        </p>
      ) : null}
    </div>
  );
}

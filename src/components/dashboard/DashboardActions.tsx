"use client";

import { useTransition } from "react";
import { GlowButton } from "@/components/ui/GlowButton";
import { DemoMutationNotice } from "@/components/deployment/DemoMutationNotice";
import { generateAutopilotPlanAction } from "@/app/actions/generate-autopilot-plan";
import { generateWeeklyReportAction } from "@/app/actions/generate-weekly-report";

interface DashboardActionsProps {
  mutationsEnabled?: boolean;
}

export function DashboardActions({ mutationsEnabled = true }: DashboardActionsProps) {
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-3">
      <DemoMutationNotice mutationsEnabled={mutationsEnabled} />
      <div className="flex flex-wrap gap-3">
        <GlowButton
          disabled={pending || !mutationsEnabled}
          onClick={() =>
            startTransition(async () => {
              await generateAutopilotPlanAction();
            })
          }
        >
          {pending ? "Generating…" : "Generate Autopilot Plan"}
        </GlowButton>
        <GlowButton
          variant="ghost"
          disabled={pending || !mutationsEnabled}
          onClick={() =>
            startTransition(async () => {
              await generateWeeklyReportAction();
            })
          }
        >
          Generate Weekly Report
        </GlowButton>
      </div>
    </div>
  );
}

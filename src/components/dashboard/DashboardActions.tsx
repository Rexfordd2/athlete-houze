"use client";

import { useTransition } from "react";
import { GlowButton } from "@/components/ui/GlowButton";
import { generateAutopilotPlanAction } from "@/app/actions/generate-autopilot-plan";
import { generateWeeklyReportAction } from "@/app/actions/generate-weekly-report";

export function DashboardActions() {
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-wrap gap-3">
      <GlowButton
        disabled={pending}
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
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            await generateWeeklyReportAction();
          })
        }
      >
        Generate Weekly Report
      </GlowButton>
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { GlowButton } from "@/components/ui/GlowButton";
import { generateAutopilotPlanAction } from "@/app/actions/generate-autopilot-plan";

/**
 * Generates a plan for the signed-in athlete. The action resolves the athlete
 * from the session and checks write access, so this control sends no id.
 */
export function GeneratePlanButton({
  label = "Generate plan",
  variant,
}: {
  label?: string;
  variant?: "ghost";
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="space-y-2">
      <GlowButton
        variant={variant}
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const result = await generateAutopilotPlanAction();
            if (!result.success) {
              setError(result.error ?? "Plan generation failed. Try again shortly.");
            }
          })
        }
      >
        {pending ? "Generating…" : label}
      </GlowButton>
      {error ? (
        <p role="status" className="text-xs text-rose-300">
          {error}
        </p>
      ) : null}
    </div>
  );
}

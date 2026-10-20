"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { GlowButton } from "@/components/ui/GlowButton";
import { generateAutopilotPlanAction } from "@/app/actions/generate-autopilot-plan";

/**
 * Generates a plan for the signed-in athlete. The action resolves the athlete
 * from the session and checks write access, so this control sends no id.
 *
 * "Regenerate plan" forces a fresh plan for today so completed actions cannot
 * leave the surface without a completable todo.
 */
export function GeneratePlanButton({
  label = "Generate plan",
  variant,
}: {
  label?: string;
  variant?: "ghost";
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const forceRegenerate = /regenerate/i.test(label);

  return (
    <div className="space-y-2">
      <GlowButton
        variant={variant}
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            try {
              const result = await generateAutopilotPlanAction(undefined, {
                forceRegenerate,
              });
              if (!result.success) {
                setError(result.error ?? "Plan generation failed. Try again shortly.");
                return;
              }
            } catch {
              setError("Plan generation failed. Try again shortly.");
              return;
            }
            router.refresh();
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

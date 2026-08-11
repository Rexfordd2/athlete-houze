import {
  autopilotPlanOutputSchema,
  type AutopilotPlanOutput,
} from "@/lib/autopilot/schemas";

/**
 * Accept only structurally complete autopilot plans.
 * Incomplete JSON (e.g. trainingMission only) must not reach UI `.slice` paths.
 */
export function parsePlanJson(
  json: Record<string, unknown> | null | undefined,
): AutopilotPlanOutput | null {
  if (!json || typeof json !== "object") return null;
  const parsed = autopilotPlanOutputSchema.safeParse(json);
  return parsed.success ? parsed.data : null;
}

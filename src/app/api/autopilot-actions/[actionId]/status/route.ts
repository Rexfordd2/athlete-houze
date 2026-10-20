import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { completeAutopilotAction } from "@/lib/autopilot/complete-action";
import {
  isDirectlySettableActionStatus,
  updateAutopilotActionStatus,
} from "@/lib/autopilot/update-action-status";
import { actionStatusSchema, completionPayloadSchema } from "@/lib/autopilot/action-schemas";
import { authorizeAutopilotActionWrite } from "@/lib/autopilot/authorize-autopilot-entity";
import { autopilotActorFromAccess } from "@/lib/autopilot/autopilot-actor";
import { autopilotStaleAthlete } from "@/lib/autopilot/stale-athlete";
import { EXPECTED_ATHLETE_CHANGED_MESSAGE } from "@/lib/auth/expected-athlete";
import { ownershipErrorResponse } from "@/lib/auth/api-guards";
import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";
import { applyPrivateApiResponseHeaders } from "@/lib/http/private-no-store";
import { redactErrorForClient } from "@/lib/dev/mvp-guards";

const bodySchema = z.object({
  status: actionStatusSchema.optional(),
  payload: completionPayloadSchema.optional(),
  /** The athlete the caller's page was showing; a mismatch means a stale tab. */
  expectedAthleteId: z.string().uuid().optional(),
});

function privateJson(request: Request, body: unknown, status: number): NextResponse {
  const response = NextResponse.json(body, { status });
  applyPrivateApiResponseHeaders(response.headers, request);
  return response;
}

/**
 * Customer Autopilot status updates. The signed-in caller must hold write
 * access to the athlete that owns the action, resolved from storage; the
 * mutation repeats that check in its own write. This path does not depend on
 * the demo-mutation flag.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ actionId: string }> },
) {
  const { actionId } = await params;

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return privateJson(request, { error: "Invalid request body" }, 400);
  }
  const { status, payload, expectedAthleteId } = parsed.data;
  if (!status) {
    return privateJson(request, { error: "status is required" }, 400);
  }
  if (status !== "completed" && !isDirectlySettableActionStatus(status)) {
    return privateJson(request, { error: "Invalid status" }, 400);
  }

  try {
    const { action, access } = await authorizeAutopilotActionWrite(actionId);
    if (
      autopilotStaleAthlete({
        expectedAthleteId,
        actionAthleteId: action.athleteId,
        activeAthleteId: access.user.activeAthleteId,
      })
    ) {
      return privateJson(
        request,
        { error: EXPECTED_ATHLETE_CHANGED_MESSAGE, code: "STALE_ATHLETE" },
        409,
      );
    }
    const actor = autopilotActorFromAccess(access);

    if (status === "completed") {
      if (action.status === "completed") {
        return privateJson(request, { success: true, alreadyCompleted: true }, 200);
      }
      const result = await completeAutopilotAction(db, actor, action.id, payload ?? {});
      return privateJson(request, { success: true, ...result }, 200);
    }

    await updateAutopilotActionStatus(db, actor, action.id, status);
    return privateJson(request, { success: true }, 200);
  } catch (error) {
    if (
      error instanceof OwnershipAuthorizationError ||
      (error instanceof Error &&
        (error.name === "OwnershipAuthorizationError" ||
          error.name === "AuthenticationRequiredError" ||
          error.name === "AccountDisabledError"))
    ) {
      return ownershipErrorResponse(error, request);
    }
    return privateJson(
      request,
      { error: redactErrorForClient(error, "Action update failed") },
      400,
    );
  }
}

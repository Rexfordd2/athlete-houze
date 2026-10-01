import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { completeAutopilotAction } from "@/lib/autopilot/complete-action";
import { updateAutopilotActionStatus } from "@/lib/autopilot/update-action-status";
import { actionStatusSchema, completionPayloadSchema } from "@/lib/autopilot/action-schemas";
import {
  assertDemoMutationsAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";

const bodySchema = z.object({
  status: actionStatusSchema.optional(),
  payload: completionPayloadSchema.optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ actionId: string }> },
) {
  try {
    assertDemoMutationsAllowed();
  } catch (err) {
    return NextResponse.json(
      { error: redactErrorForClient(err) },
      { status: 403 },
    );
  }

  const { actionId } = await params;

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  try {
    if (parsed.data.status === "completed") {
      const result = await completeAutopilotAction(
        db,
        actionId,
        parsed.data.payload ?? {},
      );
      return NextResponse.json({ success: true, ...result });
    }

    if (parsed.data.status) {
      await updateAutopilotActionStatus(db, actionId, parsed.data.status);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "status is required" }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: redactErrorForClient(error, "Action update failed") },
      { status: 400 },
    );
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import {
  completeAction,
  updateActionStatus,
} from "@/app/actions/autopilot-actions";
import { actionStatusSchema, completionPayloadSchema } from "@/lib/autopilot/action-schemas";

const bodySchema = z.object({
  status: actionStatusSchema.optional(),
  payload: completionPayloadSchema.optional(),
});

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
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (parsed.data.status === "completed") {
    const result = await completeAction(actionId, parsed.data.payload ?? {});
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json(result);
  }

  if (parsed.data.status) {
    const result = await updateActionStatus(actionId, parsed.data.status);
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json(result);
  }

  return NextResponse.json({ error: "status is required" }, { status: 400 });
}

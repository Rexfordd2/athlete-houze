import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildCoachReviewPayload,
  createCoachNote,
  isCoachReviewEnabled,
  sanitizeCoachNote,
} from "@/lib/recruiting-board/coach-review";
import {
  addCoachSessionNote,
  applyCoachTargetAction,
  loadSession,
} from "@/lib/recruiting-board/session-store";
import { tryRecruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";
import {
  assertDemoMutationAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";

const noteSchema = z.object({
  action: z.literal("add_note"),
  text: z.string().min(1).max(1000),
});

const targetActionSchema = z.object({
  action: z.literal("target_action"),
  targetId: z.string().min(1),
  coachAction: z.enum(["needs_review", "do_not_use", "safe_to_verify"]),
});

const bodySchema = z.discriminatedUnion("action", [noteSchema, targetActionSchema]);

interface RouteContext {
  params: Promise<{ sessionId: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  if (!isCoachReviewEnabled()) {
    return NextResponse.json(
      { error: "Coach review is not enabled in this environment." },
      { status: 403 },
    );
  }

  try {
    const { sessionId } = await context.params;
    const { requireApiOwnedSession, ownershipErrorResponse } = await import(
      "@/lib/auth/api-guards"
    );
    try {
      await requireApiOwnedSession(sessionId, "read", request);
    } catch (error) {
      return ownershipErrorResponse(error);
    }
    const session = await loadSession(sessionId);

    if (!session) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.json(buildCoachReviewPayload(session));
  } catch (error) {
    return (
      tryRecruitingBoardStoreErrorResponse(error) ??
      NextResponse.json(
        { error: redactErrorForClient(error, "Could not load coach review.") },
        { status: 500 },
      )
    );
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  if (!isCoachReviewEnabled()) {
    return NextResponse.json(
      { error: "Coach review is not enabled in this environment." },
      { status: 403 },
    );
  }

  try {
    assertDemoMutationAllowed();
  } catch (err) {
    return NextResponse.json(
      { error: redactErrorForClient(err) },
      { status: 403 },
    );
  }

  const { sessionId } = await context.params;

  try {
    const { requireApiOwnedSession, ownershipErrorResponse } = await import(
      "@/lib/auth/api-guards"
    );
    try {
      await requireApiOwnedSession(sessionId, "write", request);
    } catch (error) {
      return ownershipErrorResponse(error);
    }
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid coach review payload." }, { status: 400 });
  }

  try {
    const session = await loadSession(sessionId);
    if (!session) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (body.action === "add_note") {
      const text = sanitizeCoachNote(body.text);
      if (!text) {
        return NextResponse.json({ error: "Note cannot be empty." }, { status: 400 });
      }
      const updated = await addCoachSessionNote(sessionId, createCoachNote(text));
      if (!updated) {
        return NextResponse.json({ error: "Could not save note." }, { status: 500 });
      }
      return NextResponse.json(buildCoachReviewPayload(updated));
    }

    const updated = await applyCoachTargetAction(
      sessionId,
      body.targetId,
      body.coachAction,
    );
    if (!updated) {
      return NextResponse.json({ error: "Target not found." }, { status: 404 });
    }

    return NextResponse.json(buildCoachReviewPayload(updated));
  } catch (error) {
    return (
      tryRecruitingBoardStoreErrorResponse(error) ??
      NextResponse.json(
        { error: redactErrorForClient(error, "Coach review update failed.") },
        { status: 400 },
      )
    );
  }
}

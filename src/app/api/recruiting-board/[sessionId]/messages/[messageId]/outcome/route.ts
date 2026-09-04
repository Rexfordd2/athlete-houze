import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ownershipErrorResponse,
  requireApiOwnedSession,
} from "@/lib/auth/api-guards";
import {
  assertRecruitingBoardAthleteMutationsAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import { getRecruitingMessageStore } from "@/lib/recruiting-board/message-studio/get-message-store";
import {
  MessageConcurrencyError,
  MessageNotFoundError,
  MessageValidationError,
} from "@/lib/recruiting-board/message-studio/store.types";
import {
  isMessageOutcome,
  MESSAGE_OUTCOMES,
} from "@/lib/recruiting-board/message-studio/types";
import { suggestedFollowUpIso } from "@/lib/recruiting-board/message-studio/weekly-plan-mapping";

interface RouteContext {
  params: Promise<{ sessionId: string; messageId: string }>;
}

const bodySchema = z.object({
  versionToken: z.string().min(1),
  outcome: z.enum(MESSAGE_OUTCOMES),
  notes: z.string().max(2000).optional(),
});

export async function POST(request: Request, context: RouteContext) {
  try {
    assertRecruitingBoardAthleteMutationsAllowed();
  } catch (err) {
    return NextResponse.json(
      { error: redactErrorForClient(err) },
      { status: 403 },
    );
  }

  const { sessionId, messageId } = await context.params;

  let access;
  try {
    access = await requireApiOwnedSession(sessionId, "write", request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid outcome payload." }, { status: 400 });
  }

  if (!isMessageOutcome(body.outcome)) {
    return NextResponse.json({ error: "Unknown outcome." }, { status: 400 });
  }

  try {
    const store = getRecruitingMessageStore();
    const existing = await store.getById(sessionId, messageId);
    if (!existing) {
      return NextResponse.json({ error: "Message not found." }, { status: 404 });
    }
    if (existing.isPracticeDraft && body.outcome === "copied") {
      return NextResponse.json(
        { error: "Practice drafts cannot be copied as ready messages." },
        { status: 400 },
      );
    }

    const message = await store.logOutcome({
      messageId,
      sessionId,
      versionToken: body.versionToken,
      outcome: body.outcome,
      notes: body.notes,
      followUpDueAt:
        body.outcome === "sent_manually" || body.outcome === "follow_up_planned"
          ? suggestedFollowUpIso()
          : null,
      editedByUserId: access.userId,
    });

    return NextResponse.json({
      message,
      followUpDueAt: message.followUpDueAt,
      copyOnlyReminder:
        body.outcome === "copied"
          ? "Copied. Send it yourself through the official path you verified."
          : null,
    });
  } catch (error) {
    if (error instanceof MessageConcurrencyError) {
      return NextResponse.json(
        { error: error.message, code: "VERSION_CONFLICT" },
        { status: 409 },
      );
    }
    if (error instanceof MessageNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof MessageValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: redactErrorForClient(error, "Could not log outcome.") },
      { status: 500 },
    );
  }
}

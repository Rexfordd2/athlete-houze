import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ownershipErrorResponse,
  requireApiOwnedSession,
} from "@/lib/auth/api-guards";
import { requireStudioAuthor } from "@/lib/recruiting-board/message-studio/studio-auth";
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
import { MESSAGE_CHANGE_SOURCES, isAiAssistOperation } from "@/lib/recruiting-board/message-studio/types";

interface RouteContext {
  params: Promise<{ sessionId: string; messageId: string }>;
}

const bodySchema = z.object({
  versionToken: z.string().min(1),
  subject: z.string().max(500),
  body: z.string().max(8000),
  greeting: z.string().max(500).optional(),
  closing: z.string().max(1000).optional(),
  changeSource: z.enum(MESSAGE_CHANGE_SOURCES),
  aiOperation: z.string().min(1),
  safetyResult: z.record(z.string(), z.unknown()).optional(),
  athleteFactIds: z.array(z.string()).optional(),
  targetFactIds: z.array(z.string()).optional(),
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
    access = await requireStudioAuthor(sessionId, request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid accept payload." }, { status: 400 });
  }

  if (!isAiAssistOperation(body.aiOperation)) {
    return NextResponse.json({ error: "Unknown AI operation." }, { status: 400 });
  }

  try {
    const message = await getRecruitingMessageStore().acceptAiSuggestion({
      messageId,
      sessionId,
      versionToken: body.versionToken,
      subject: body.subject,
      body: body.body,
      greeting: body.greeting,
      closing: body.closing,
      changeSource: body.changeSource,
      aiOperation: body.aiOperation,
      safetyResult: body.safetyResult,
      athleteFactIds: body.athleteFactIds,
      targetFactIds: body.targetFactIds,
      editedByUserId: access.userId,
    });
    return NextResponse.json({ message });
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
      { error: redactErrorForClient(error, "Could not accept suggestion.") },
      { status: 500 },
    );
  }
}

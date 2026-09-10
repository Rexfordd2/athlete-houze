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

interface RouteContext {
  params: Promise<{ sessionId: string; messageId: string }>;
}

const restoreSchema = z.object({
  versionToken: z.string().min(1),
  versionNumber: z.number().int().positive(),
});

export async function GET(request: Request, context: RouteContext) {
  const { sessionId, messageId } = await context.params;

  try {
    await requireApiOwnedSession(sessionId, "read", request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  try {
    const store = getRecruitingMessageStore();
    const message = await store.getById(sessionId, messageId);
    if (!message) {
      return NextResponse.json({ error: "Message not found." }, { status: 404 });
    }
    const versions = await store.listVersions(messageId);
    return NextResponse.json({ versions });
  } catch (error) {
    return NextResponse.json(
      { error: redactErrorForClient(error, "Could not load versions.") },
      { status: 500 },
    );
  }
}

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

  let body: z.infer<typeof restoreSchema>;
  try {
    body = restoreSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid restore payload." }, { status: 400 });
  }

  try {
    const message = await getRecruitingMessageStore().restoreVersion({
      messageId,
      sessionId,
      versionNumber: body.versionNumber,
      versionToken: body.versionToken,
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
      { error: redactErrorForClient(error, "Could not restore version.") },
      { status: 500 },
    );
  }
}

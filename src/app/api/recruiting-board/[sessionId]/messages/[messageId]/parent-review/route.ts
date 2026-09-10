import { NextResponse } from "next/server";
import { z } from "zod";
import { ownershipErrorResponse } from "@/lib/auth/api-guards";
import {
  assertRecruitingBoardAthleteMutationsAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import { getRecruitingMessageStore } from "@/lib/recruiting-board/message-studio/get-message-store";
import { requireStudioParentReviewer } from "@/lib/recruiting-board/message-studio/studio-auth";
import {
  MessageConcurrencyError,
  MessageNotFoundError,
  MessageValidationError,
} from "@/lib/recruiting-board/message-studio/store.types";

interface RouteContext {
  params: Promise<{ sessionId: string; messageId: string }>;
}

const bodySchema = z.object({
  versionToken: z.string().min(1),
  decision: z.enum(["approved", "changes_requested"]),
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
    access = await requireStudioParentReviewer(sessionId, request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid parent review payload." }, { status: 400 });
  }

  try {
    const store = getRecruitingMessageStore();
    const message = await store.setParentReview({
      messageId,
      sessionId,
      versionToken: body.versionToken,
      parentReviewStatus: body.decision,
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
      { error: redactErrorForClient(error, "Could not record parent review.") },
      { status: 500 },
    );
  }
}

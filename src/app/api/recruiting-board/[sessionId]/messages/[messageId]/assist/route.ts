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
import { checkRateLimit, clientKeyFromRequest } from "@/lib/security/rate-limit";
import { getRecruitingSessionStore } from "@/lib/recruiting-board/get-session-store";
import {
  assertAssistOperation,
  runMessageAssist,
} from "@/lib/recruiting-board/message-studio/ai-assist";
import { loadAthleteMessageContext } from "@/lib/recruiting-board/message-studio/load-athlete-message-context";
import { buildTargetMessageContext } from "@/lib/recruiting-board/message-studio/context";
import { getRecruitingMessageStore } from "@/lib/recruiting-board/message-studio/get-message-store";
import { MessageValidationError } from "@/lib/recruiting-board/message-studio/store.types";
import { MAX_CUSTOM_INSTRUCTION_CHARS } from "@/lib/recruiting-board/message-studio/types";

interface RouteContext {
  params: Promise<{ sessionId: string; messageId: string }>;
}

const bodySchema = z.object({
  operation: z.string().min(1),
  customInstruction: z.string().max(MAX_CUSTOM_INSTRUCTION_CHARS).optional(),
  idempotencyKey: z.string().min(8).max(128).optional(),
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

  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for");
  const rl = checkRateLimit(clientKeyFromRequest({ ip, route: "message-assist" }), {
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.ok) {
    return NextResponse.json(
      {
        error: "Too many AI requests. Try again shortly.",
        quotaClass: "ip_rate_limit",
        aiAvailable: true,
        quotaAvailable: false,
      },
      { status: 429 },
    );
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid assist payload." }, { status: 400 });
  }

  let operation;
  try {
    operation = assertAssistOperation(body.operation);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof MessageValidationError
            ? error.message
            : "Unknown AI operation.",
      },
      { status: 400 },
    );
  }

  try {
    const sessionStore = getRecruitingSessionStore();
    const session = await sessionStore.getSession(sessionId);
    if (!session?.package) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    const messageStore = getRecruitingMessageStore();
    const message = await messageStore.getById(sessionId, messageId);
    if (!message) {
      return NextResponse.json({ error: "Message not found." }, { status: 404 });
    }

    if (session.targetStatuses?.[message.targetId]?.status === "do_not_use") {
      return NextResponse.json(
        { error: "This school is marked do not use." },
        { status: 400 },
      );
    }

    const target = session.package.best25Targets.find((t) => t.id === message.targetId);
    if (!target) {
      return NextResponse.json({ error: "Target not found." }, { status: 404 });
    }

    const result = await runMessageAssist({
      store: messageStore,
      message,
      operation,
      customInstruction: body.customInstruction,
      athlete: await loadAthleteMessageContext(session.intake, access.athleteId),
      target: buildTargetMessageContext(target),
      idempotencyKey: body.idempotencyKey,
      allowMockForTests: process.env.NODE_ENV === "test",
    });

    if (!result.ok) {
      const status =
        result.quotaClass === "athlete_hourly_limit" ||
        result.quotaClass === "ip_rate_limit"
          ? 429
          : 503;
      return NextResponse.json(
        {
          error: result.publicError,
          aiAvailable: true,
          quotaAvailable: false,
          safetyOutcome: result.safetyOutcome,
          // Internal classification for authenticated clients/tests only.
          quotaClass: result.quotaClass,
        },
        { status },
      );
    }

    return NextResponse.json({
      suggestion: result.suggestion,
      provider: result.provider,
      // Never expose model name in athlete-facing payload keys that UI might dump;
      // keep for internal clients only under meta.
      meta: {
        latencyMs: result.latencyMs,
      },
      acceptanceRequired: true,
    });
  } catch {
    return NextResponse.json(
      {
        error:
          "AI help is temporarily unavailable. Your message is saved and you can continue editing.",
      },
      { status: 503 },
    );
  }
}

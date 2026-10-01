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
import { getRecruitingSessionStore } from "@/lib/recruiting-board/get-session-store";
import {
  buildMessageQueue,
  findEngineDraftForTarget,
} from "@/lib/recruiting-board/message-studio/queue";
import { ensureMessageWorkspace } from "@/lib/recruiting-board/message-studio/ensure-message";
import { getRecruitingMessageStore } from "@/lib/recruiting-board/message-studio/get-message-store";
import {
  MessageNotFoundError,
  MessageValidationError,
} from "@/lib/recruiting-board/message-studio/store.types";
import { loadAthleteMessageContext } from "@/lib/recruiting-board/message-studio/load-athlete-message-context";
import { isLiveAiConfigured } from "@/lib/recruiting-board/message-studio/ai-assist";
import { ensureWorkersAiEnvVars } from "@/lib/ai/cloudflare-ai-binding";

interface RouteContext {
  params: Promise<{ sessionId: string }>;
}

const createSchema = z.object({
  targetId: z.string().min(1),
  createFromScratch: z.boolean().optional(),
  allowPracticeDraft: z.boolean().optional(),
});

export async function GET(request: Request, context: RouteContext) {
  const { sessionId } = await context.params;

  let access;
  try {
    access = await requireApiOwnedSession(sessionId, "read", request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  try {
    await ensureWorkersAiEnvVars();
    const sessionStore = getRecruitingSessionStore();
    const session = await sessionStore.getSession(sessionId);
    if (!session?.package) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    const messageStore = getRecruitingMessageStore();
    const messages = await messageStore.listBySession(sessionId);
    const bestTargets = session.package.best25Targets ?? [];
    const queue = buildMessageQueue({
      bestTargets,
      messages,
      engineDrafts: session.package.outreachDrafts ?? [],
      targetStatuses: session.targetStatuses ?? null,
    });

    const providerAvailable = isLiveAiConfigured();

    return NextResponse.json({
      sessionId,
      athleteId: access.athleteId,
      messages,
      queue,
      // Backward-compatible flag: live provider selected (not quota/eligibility).
      aiAvailable: providerAvailable,
      providerAvailable,
      athleteContext: await loadAthleteMessageContext(
        session.intake,
        access.athleteId,
      ),
      userId: access.userId,
      queueMeta: {
        bestTargetCount: bestTargets.length,
        messageCount: messages.length,
        queueCount: queue.length,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: redactErrorForClient(error, "Could not load messages.") },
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

  const { sessionId } = await context.params;

  let access;
  try {
    access = await requireStudioAuthor(sessionId, request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  let body: z.infer<typeof createSchema>;
  try {
    body = createSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid create payload." }, { status: 400 });
  }

  try {
    const sessionStore = getRecruitingSessionStore();
    const session = await sessionStore.getSession(sessionId);
    if (!session?.package) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    const target = session.package.best25Targets.find((t) => t.id === body.targetId);
    if (!target) {
      return NextResponse.json({ error: "Target not found." }, { status: 404 });
    }

    const workflow = session.targetStatuses?.[target.id]?.status;
    if (workflow === "do_not_use") {
      return NextResponse.json(
        { error: "This school is marked do not use." },
        { status: 400 },
      );
    }

    const engineDraft = findEngineDraftForTarget(
      session.package.outreachDrafts,
      target,
    );
    const youthPath = Boolean(
      (session.intake as { youthPath?: boolean } | undefined)?.youthPath,
    );

    const result = await ensureMessageWorkspace({
      store: getRecruitingMessageStore(),
      sessionId,
      athleteId: access.athleteId,
      target,
      engineDraft,
      intake: session.intake,
      youthPath,
      userId: access.userId,
      createFromScratch: body.createFromScratch,
      allowPracticeDraft: body.allowPracticeDraft,
    });

    if (!result.message) {
      return NextResponse.json(
        { error: result.blockedReason ?? "Cannot create message." },
        { status: 400 },
      );
    }

    return NextResponse.json({
      message: result.message,
      created: result.created,
    });
  } catch (error) {
    if (error instanceof MessageValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof MessageNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    return NextResponse.json(
      { error: redactErrorForClient(error, "Could not create message.") },
      { status: 500 },
    );
  }
}
